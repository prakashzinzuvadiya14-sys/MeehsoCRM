import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AdsChargeEntry,
  MeeshoOrder,
  MeeshoOrderPayment,
  OrderStatus,
  PlatformChargeEntry,
  SavedBatchSummary,
  SkuImageConfig,
} from '../types/crm';
import {
  deduplicateOrders,
  makeAdsDocId,
  makeOrderDocId,
  makePaymentDocId,
  makePlatformDocId,
  mergeAdsById,
  mergeOrdersById,
  mergePaymentsById,
  mergePlatformChargesById,
  normalizeSkuKey,
} from '../utils/reconciliation';
import { normalizeSkuImageConfig, validateImageDataUrl } from '../utils/skuImage';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const BATCH_CHUNK_SIZE = 400;

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (SAFE_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function clampString(value: string, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function safeNum(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

export async function ensureSellerProfile(user: User): Promise<void> {
  if (!user.uid || !SAFE_ID_REGEX.test(user.uid)) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        storeName:
          clampString(user.displayName || 'Meesho Seller Store', 100) || 'Meesho Seller Store',
        email: clampString(user.email || '', 150),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudWorkspaceRecords {
  orders: MeeshoOrder[];
  payments: MeeshoOrderPayment[];
  adsCharges: AdsChargeEntry[];
  platformCharges: PlatformChargeEntry[];
}

export async function loadCloudWorkspaceRecords(uid: string): Promise<CloudWorkspaceRecords> {
  if (!uid) {
    return { orders: [], payments: [], adsCharges: [], platformCharges: [] };
  }

  const ordersPath = `users/${uid}/orders`;
  const paymentsPath = `users/${uid}/orderPayments`;
  const adsPath = `users/${uid}/adsCharges`;
  const platformPath = `users/${uid}/platformCharges`;

  let orders: MeeshoOrder[] = [];
  let payments: MeeshoOrderPayment[] = [];
  let adsCharges: AdsChargeEntry[] = [];
  let platformCharges: PlatformChargeEntry[] = [];

  try {
    const q = query(
      collection(db, 'users', uid, 'orders'),
      where('ownerId', '==', uid),
      limit(2500)
    );
    const snap = await getDocs(q);
    orders = mergeOrdersById(
      [],
      snap.docs.map((d) => {
        const data = d.data();
        return {
          orderId: String(data.orderId ?? ''),
          orderDate: String(data.orderDate ?? ''),
          catalogId: data.catalogId ? String(data.catalogId) : undefined,
          packetId: data.packetId ? String(data.packetId) : undefined,
          productName: String(data.productName ?? ''),
          sku: String(data.sku ?? ''),
          size: data.size ? String(data.size) : undefined,
          quantity: Number(data.quantity ?? 1),
          listedPrice: Number(data.listedPrice ?? 0),
          discountedPrice: Number(data.discountedPrice ?? 0),
          status: (data.status as OrderStatus) || 'READY_TO_SHIP',
          rawStatus: String(data.rawStatus ?? ''),
          customerState: data.customerState ? String(data.customerState) : undefined,
        };
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ordersPath);
  }

  try {
    const q = query(
      collection(db, 'users', uid, 'orderPayments'),
      where('ownerId', '==', uid),
      limit(2500)
    );
    const snap = await getDocs(q);
    payments = mergePaymentsById(
      [],
      snap.docs.map((d) => {
        const data = d.data();
        return {
          orderId: String(data.orderId ?? ''),
          sku: String(data.sku ?? ''),
          productName: data.productName ? String(data.productName) : undefined,
          orderDate: data.orderDate ? String(data.orderDate) : undefined,
          paymentDate: data.paymentDate ? String(data.paymentDate) : undefined,
          transactionId: data.transactionId ? String(data.transactionId) : undefined,
          liveOrderStatus: data.liveOrderStatus ? String(data.liveOrderStatus) : undefined,
          saleAmount: Number(data.saleAmount ?? 0),
          shippingCharge: Number(data.shippingCharge ?? 0),
          returnShippingCharge: Number(data.returnShippingCharge ?? 0),
          commissionAndTax: Number(data.commissionAndTax ?? 0),
          claimsAndRecovery: Number(data.claimsAndRecovery ?? 0),
          settlementAmount: Number(data.settlementAmount ?? 0),
          paymentStatus:
            (data.paymentStatus as 'RECEIVED' | 'ON_HOLD' | 'DEDUCTED') || 'RECEIVED',
          rawPaymentStatus: String(data.rawPaymentStatus ?? ''),
        };
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, paymentsPath);
  }

  try {
    const q = query(
      collection(db, 'users', uid, 'adsCharges'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    adsCharges = mergeAdsById(
      [],
      snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          date: String(data.date ?? ''),
          campaignName: String(data.campaignName ?? ''),
          adType: String(data.adType ?? 'CPC Ads'),
          amount: Number(data.amount ?? 0),
          gstAmount: Number(data.gstAmount ?? 0),
          totalDeduction: Number(data.totalDeduction ?? 0),
        };
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, adsPath);
  }

  try {
    const q = query(
      collection(db, 'users', uid, 'platformCharges'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    platformCharges = mergePlatformChargesById(
      [],
      snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          date: String(data.date ?? ''),
          chargeType: String(data.chargeType ?? ''),
          orderId: data.orderId ? String(data.orderId) : undefined,
          amount: Number(data.amount ?? 0),
          description: data.description ? String(data.description) : undefined,
        };
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, platformPath);
  }

  return { orders, payments, adsCharges, platformCharges };
}

async function clearUserSubcollection(uid: string, subcollectionName: string): Promise<void> {
  const path = `users/${uid}/${subcollectionName}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollectionName),
      where('ownerId', '==', uid),
      limit(2500)
    );
    const snap = await getDocs(q);
    for (let i = 0; i < snap.docs.length; i += BATCH_CHUNK_SIZE) {
      const chunk = snap.docs.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCloudWorkspaceRecords(uid: string): Promise<void> {
  if (!uid) return;
  await clearUserSubcollection(uid, 'orders');
  await clearUserSubcollection(uid, 'orderPayments');
  await clearUserSubcollection(uid, 'adsCharges');
  await clearUserSubcollection(uid, 'platformCharges');
}

export async function persistCloudOrders(
  uid: string,
  orders: MeeshoOrder[],
  replaceExisting: boolean
): Promise<number> {
  if (!uid) return 0;
  const { uniqueOrders } = deduplicateOrders(orders);
  if (replaceExisting) {
    await clearUserSubcollection(uid, 'orders');
  }
  const path = `users/${uid}/orders`;
  try {
    for (let i = 0; i < uniqueOrders.length; i += BATCH_CHUNK_SIZE) {
      const chunk = uniqueOrders.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const o of chunk) {
        const docId = sanitizeId(makeOrderDocId(o), 'ord');
        const payload: Record<string, unknown> = {
          docId,
          ownerId: uid,
          orderId: clampString(o.orderId, 120) || docId,
          orderDate: clampString(o.orderDate, 20) || new Date().toISOString().slice(0, 10),
          productName: clampString(o.productName, 240) || 'Meesho Product',
          sku: clampString(o.sku, 120) || 'SKU',
          quantity: Math.max(1, Math.round(safeNum(o.quantity))),
          listedPrice: Math.max(0, safeNum(o.listedPrice)),
          discountedPrice: Math.max(0, safeNum(o.discountedPrice)),
          status: o.status,
          rawStatus: clampString(o.rawStatus, 80) || o.status,
          updatedAt: serverTimestamp(),
        };
        if (o.catalogId) payload.catalogId = clampString(o.catalogId, 80);
        if (o.packetId) payload.packetId = clampString(o.packetId, 120);
        if (o.size) payload.size = clampString(o.size, 60);
        if (o.customerState) payload.customerState = clampString(o.customerState, 80);

        batch.set(doc(db, 'users', uid, 'orders', docId), payload);
      }
      await batch.commit();
    }
    return uniqueOrders.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistCloudPaymentsWorkbook(
  uid: string,
  payments: MeeshoOrderPayment[],
  adsCharges: AdsChargeEntry[],
  platformCharges: PlatformChargeEntry[],
  replaceExisting: boolean
): Promise<{ paymentsCount: number; adsCount: number; platformCount: number }> {
  if (!uid) return { paymentsCount: 0, adsCount: 0, platformCount: 0 };

  const uniquePayments = mergePaymentsById([], payments);
  const uniqueAds = mergeAdsById([], adsCharges);
  const uniquePlatform = mergePlatformChargesById([], platformCharges);

  if (replaceExisting) {
    await clearUserSubcollection(uid, 'orderPayments');
    await clearUserSubcollection(uid, 'adsCharges');
    await clearUserSubcollection(uid, 'platformCharges');
  }

  const paymentsPath = `users/${uid}/orderPayments`;
  try {
    for (let i = 0; i < uniquePayments.length; i += BATCH_CHUNK_SIZE) {
      const chunk = uniquePayments.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const p of chunk) {
        const docId = sanitizeId(makePaymentDocId(p), 'pay');
        const payload: Record<string, unknown> = {
          docId,
          ownerId: uid,
          orderId: clampString(p.orderId, 120) || docId,
          sku: clampString(p.sku, 120),
          saleAmount: safeNum(p.saleAmount),
          shippingCharge: Math.max(0, safeNum(p.shippingCharge)),
          returnShippingCharge: Math.max(0, safeNum(p.returnShippingCharge)),
          commissionAndTax: Math.max(0, safeNum(p.commissionAndTax)),
          claimsAndRecovery: safeNum(p.claimsAndRecovery),
          settlementAmount: safeNum(p.settlementAmount),
          paymentStatus: p.paymentStatus,
          rawPaymentStatus: clampString(p.rawPaymentStatus, 80) || p.paymentStatus,
          updatedAt: serverTimestamp(),
        };
        if (p.productName) payload.productName = clampString(p.productName, 240);
        if (p.orderDate) payload.orderDate = clampString(p.orderDate, 20);
        if (p.paymentDate) payload.paymentDate = clampString(p.paymentDate, 20);
        if (p.transactionId) payload.transactionId = clampString(p.transactionId, 120);
        if (p.liveOrderStatus) payload.liveOrderStatus = clampString(p.liveOrderStatus, 80);

        batch.set(doc(db, 'users', uid, 'orderPayments', docId), payload);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, paymentsPath);
  }

  const adsPath = `users/${uid}/adsCharges`;
  try {
    for (let i = 0; i < uniqueAds.length; i += BATCH_CHUNK_SIZE) {
      const chunk = uniqueAds.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const a of chunk) {
        const docId = sanitizeId(makeAdsDocId(a), 'ads');
        batch.set(doc(db, 'users', uid, 'adsCharges', docId), {
          docId,
          ownerId: uid,
          date: clampString(a.date, 20) || new Date().toISOString().slice(0, 10),
          campaignName: clampString(a.campaignName, 180) || 'Ads Campaign',
          adType: clampString(a.adType, 80) || 'CPC Ads',
          amount: Math.max(0, safeNum(a.amount)),
          gstAmount: Math.max(0, safeNum(a.gstAmount)),
          totalDeduction: Math.max(0, safeNum(a.totalDeduction)),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, adsPath);
  }

  const platformPath = `users/${uid}/platformCharges`;
  try {
    for (let i = 0; i < uniquePlatform.length; i += BATCH_CHUNK_SIZE) {
      const chunk = uniquePlatform.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const c of chunk) {
        const docId = sanitizeId(makePlatformDocId(c), 'plt');
        const payload: Record<string, unknown> = {
          docId,
          ownerId: uid,
          date: clampString(c.date, 20) || new Date().toISOString().slice(0, 10),
          chargeType: clampString(c.chargeType, 140) || 'Platform Charge',
          amount: safeNum(c.amount),
          updatedAt: serverTimestamp(),
        };
        if (c.orderId) payload.orderId = clampString(c.orderId, 120);
        if (c.description) payload.description = clampString(c.description, 240);

        batch.set(doc(db, 'users', uid, 'platformCharges', docId), payload);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, platformPath);
  }

  return {
    paymentsCount: uniquePayments.length,
    adsCount: uniqueAds.length,
    platformCount: uniquePlatform.length,
  };
}

export async function loadCloudBatches(uid: string): Promise<SavedBatchSummary[]> {
  if (!uid) return [];
  const path = `users/${uid}/batches`;
  try {
    const q = query(
      collection(db, 'users', uid, 'batches'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAt =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      return {
        id: d.id,
        label: String(data.label ?? 'Untitled Batch'),
        ordersFileName: String(data.ordersFileName ?? ''),
        paymentsFileName: String(data.paymentsFileName ?? ''),
        dateFrom: String(data.dateFrom ?? ''),
        dateTo: String(data.dateTo ?? ''),
        totalOrders: Number(data.totalOrders ?? 0),
        deliveredOrders: Number(data.deliveredOrders ?? 0),
        returnedOrders: Number(data.returnedOrders ?? 0),
        rtoOrders: Number(data.rtoOrders ?? 0),
        cancelledOrders: Number(data.cancelledOrders ?? 0),
        paymentReceived: Number(data.paymentReceived ?? 0),
        paymentOnHold: Number(data.paymentOnHold ?? 0),
        adsCharges: Number(data.adsCharges ?? 0),
        platformCharges: Number(data.platformCharges ?? 0),
        netBankPayout: Number(data.netBankPayout ?? 0),
        createdAt,
        source: 'cloud' as const,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudBatch(
  uid: string,
  batch: Omit<SavedBatchSummary, 'id' | 'createdAt' | 'source'>
): Promise<SavedBatchSummary> {
  const batchId = sanitizeId(
    `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    'batch'
  );
  const path = `users/${uid}/batches/${batchId}`;
  const payload = {
    id: batchId,
    ownerId: uid,
    label: clampString(batch.label || 'Reconciliation Batch', 120) || 'Reconciliation Batch',
    ordersFileName: clampString(batch.ordersFileName, 180),
    paymentsFileName: clampString(batch.paymentsFileName, 180),
    dateFrom: clampString(batch.dateFrom, 20),
    dateTo: clampString(batch.dateTo, 20),
    totalOrders: safeNum(batch.totalOrders),
    deliveredOrders: safeNum(batch.deliveredOrders),
    returnedOrders: safeNum(batch.returnedOrders),
    rtoOrders: safeNum(batch.rtoOrders),
    cancelledOrders: safeNum(batch.cancelledOrders),
    paymentReceived: safeNum(batch.paymentReceived),
    paymentOnHold: safeNum(batch.paymentOnHold),
    adsCharges: safeNum(batch.adsCharges),
    platformCharges: safeNum(batch.platformCharges),
    netBankPayout: safeNum(batch.netBankPayout),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'batches', batchId), payload);
    return {
      ...batch,
      id: batchId,
      createdAt: new Date().toISOString(),
      source: 'cloud',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudBatch(uid: string, batchId: string): Promise<void> {
  if (!SAFE_ID_REGEX.test(batchId)) return;
  const path = `users/${uid}/batches/${batchId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'batches', batchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCloudSkuCosts(uid: string): Promise<Record<string, number>> {
  if (!uid) return {};
  const path = `users/${uid}/skuCosts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'skuCosts'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    const result: Record<string, number> = {};
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.sku === 'string' && typeof data.unitCost === 'number') {
        result[data.sku] = data.unitCost;
      }
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudSkuCost(
  uid: string,
  sku: string,
  productName: string,
  unitCost: number
): Promise<void> {
  const skuKey = sanitizeId(normalizeSkuKey(sku), 'sku');
  const path = `users/${uid}/skuCosts/${skuKey}`;
  try {
    await setDoc(doc(db, 'users', uid, 'skuCosts', skuKey), {
      skuKey,
      ownerId: uid,
      sku: clampString(sku, 120) || skuKey,
      productName: clampString(productName, 180),
      unitCost: Math.max(0, safeNum(unitCost)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudSkuMedia(uid: string): Promise<Record<string, SkuImageConfig>> {
  if (!uid) return {};
  const path = `users/${uid}/skuMedia`;
  try {
    const q = query(
      collection(db, 'users', uid, 'skuMedia'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    const result: Record<string, SkuImageConfig> = {};
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.sku === 'string' && typeof data.imageDataUrl === 'string') {
        const normalized = normalizeSkuImageConfig(data.sku, {
          imageDataUrl: data.imageDataUrl,
          objectFit: data.objectFit === 'contain' ? 'contain' : 'cover',
          desktop: {
            width: Number(data.desktopWidth),
            height: Number(data.desktopHeight),
          },
          tablet: {
            width: Number(data.tabletWidth),
            height: Number(data.tabletHeight),
          },
          mobile: {
            width: Number(data.mobileWidth),
            height: Number(data.mobileHeight),
          },
        });
        if (normalized.imageDataUrl) {
          result[normalized.sku] = normalized;
        }
      }
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudSkuMedia(uid: string, config: SkuImageConfig): Promise<void> {
  const normalized = normalizeSkuImageConfig(config.sku, config);
  if (!validateImageDataUrl(normalized.imageDataUrl)) {
    throw new Error('Invalid or oversized SKU product image.');
  }
  const skuKey = sanitizeId(normalizeSkuKey(normalized.sku), 'sku');
  const path = `users/${uid}/skuMedia/${skuKey}`;
  try {
    await setDoc(doc(db, 'users', uid, 'skuMedia', skuKey), {
      skuKey,
      ownerId: uid,
      sku: clampString(normalized.sku, 120) || skuKey,
      imageDataUrl: normalized.imageDataUrl,
      objectFit: normalized.objectFit,
      desktopWidth: normalized.desktop.width,
      desktopHeight: normalized.desktop.height,
      tabletWidth: normalized.tablet.width,
      tabletHeight: normalized.tablet.height,
      mobileWidth: normalized.mobile.width,
      mobileHeight: normalized.mobile.height,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudSkuMedia(uid: string, sku: string): Promise<void> {
  const skuKey = sanitizeId(normalizeSkuKey(sku), 'sku');
  const path = `users/${uid}/skuMedia/${skuKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skuMedia', skuKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
