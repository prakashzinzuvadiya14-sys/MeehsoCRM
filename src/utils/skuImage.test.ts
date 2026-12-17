import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResponsiveImageVars,
  clampDimensionBox,
  clampImageDimension,
  DEFAULT_SKU_IMAGE_DIMENSIONS,
  estimateDataUrlKilobytes,
  normalizeSkuImageConfig,
  scaleHeightForWidth,
  scaleWidthForHeight,
  SKU_IMAGE_MAX_DATA_URL_LENGTH,
  validateImageDataUrl,
} from './skuImage';

test('clampImageDimension enforces per-screen min and max bounds', () => {
  assert.equal(clampImageDimension(10, 'width', 'mobile'), 32);
  assert.equal(clampImageDimension(500, 'width', 'mobile'), 280);
  assert.equal(clampImageDimension(500, 'width', 'tablet'), 320);
  assert.equal(clampImageDimension(500, 'width', 'desktop'), 360);
  assert.equal(clampImageDimension(Number.NaN, 'height', 'desktop'), DEFAULT_SKU_IMAGE_DIMENSIONS.desktop.height);
});

test('clampDimensionBox preserves valid sizes and falls back safely', () => {
  assert.deepEqual(clampDimensionBox({ width: 120, height: 150 }, 'desktop'), {
    width: 120,
    height: 150,
  });
  assert.deepEqual(clampDimensionBox(undefined, 'mobile'), DEFAULT_SKU_IMAGE_DIMENSIONS.mobile);
});

test('scaleHeightForWidth and scaleWidthForHeight respect aspect ratio and bounds', () => {
  const scaledH = scaleHeightForWidth(120, 0.75, 'desktop'); // 3:4 portrait -> 120x160
  assert.deepEqual(scaledH, { width: 120, height: 160 });

  const scaledW = scaleWidthForHeight(100, 1.5, 'tablet'); // 3:2 landscape -> 150x100
  assert.deepEqual(scaledW, { width: 150, height: 100 });
});

test('validateImageDataUrl accepts compact image base64 and rejects invalid or oversized payloads', () => {
  const sampleValid = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  assert.equal(validateImageDataUrl(sampleValid), true);
  assert.equal(validateImageDataUrl('https://example.com/photo.jpg'), false);
  assert.equal(validateImageDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(
    validateImageDataUrl(`data:image/jpeg;base64,${'A'.repeat(SKU_IMAGE_MAX_DATA_URL_LENGTH)}`),
    false
  );
});

test('normalizeSkuImageConfig builds safe CSS variables and byte estimates', () => {
  const sampleValid = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  const cfg = normalizeSkuImageConfig('KURTI-RED-M', {
    imageDataUrl: sampleValid,
    objectFit: 'contain',
    desktop: { width: 140, height: 160 },
    tablet: { width: 110, height: 120 },
    mobile: { width: 90, height: 95 },
  });

  assert.equal(cfg.objectFit, 'contain');
  assert.deepEqual(buildResponsiveImageVars(cfg), {
    '--sku-w-sm': '90px',
    '--sku-h-sm': '95px',
    '--sku-w-md': '110px',
    '--sku-h-md': '120px',
    '--sku-w-lg': '140px',
    '--sku-h-lg': '160px',
  });
  assert.ok(estimateDataUrlKilobytes(sampleValid) >= 1);
});

test('SkuPerformanceView and SkuImageModal render responsive product image slots and screen-size controls', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SkuPerformanceView } = await import('../components/SkuPerformanceView');
  const { SkuImageModal } = await import('../components/SkuImageModal');

  const sampleDataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const media = normalizeSkuImageConfig('ANARKALI-BLUE-L', {
    imageDataUrl: sampleDataUrl,
    objectFit: 'contain',
    desktop: { width: 150, height: 180 },
    tablet: { width: 100, height: 120 },
    mobile: { width: 88, height: 96 },
  });

  const viewHtml = renderToStaticMarkup(
    React.createElement(SkuPerformanceView, {
      skus: [
        {
          sku: 'ANARKALI-BLUE-L',
          catalogId: 'CAT-101',
          productName: 'Blue Embroidered Anarkali Kurti',
          totalOrders: 24,
          totalUnits: 24,
          delivered: 18,
          inTransitOrRts: 2,
          cancelled: 1,
          customerReturn: 2,
          rto: 1,
          returnRatePercent: 12.5,
          listedSales: 12000,
          grossSales: 10800,
          deliveredSales: 8100,
          paymentReceived: 7400,
          paymentOnHold: 400,
          returnDeductions: 250,
          unitCost: 220,
          totalCost: 3960,
          netProfit: 3440,
          marginPercent: 31.8,
        },
        {
          sku: 'SAREE-GOLD-FREE',
          productName: 'Zari Border Silk Saree',
          totalOrders: 10,
          totalUnits: 10,
          delivered: 8,
          inTransitOrRts: 1,
          cancelled: 0,
          customerReturn: 1,
          rto: 0,
          returnRatePercent: 10,
          listedSales: 6500,
          grossSales: 5800,
          deliveredSales: 4640,
          paymentReceived: 4100,
          paymentOnHold: 0,
          returnDeductions: 90,
          unitCost: 290,
          totalCost: 2320,
          netProfit: 1780,
          marginPercent: 30.6,
        },
      ],
      hasPaymentSheetData: true,
      skuMedia: { 'ANARKALI-BLUE-L': media },
      onUpdateSkuCost: () => {},
      onSaveSkuMedia: () => {},
      onRemoveSkuMedia: () => {},
      onExportCsv: () => {},
      onExportExcel: () => {},
    })
  );

  assert.match(viewHtml, /Product Image/);
  assert.match(viewHtml, /Edit image and size for ANARKALI-BLUE-L/);
  assert.match(viewHtml, /Upload image for SAREE-GOLD-FREE/);
  assert.match(viewHtml, /--sku-w-lg:150px/);
  assert.match(viewHtml, /--sku-h-sm:96px/);
  assert.match(viewHtml, /150×180/);
  assert.match(viewHtml, /88×96/);

  const modalHtml = renderToStaticMarkup(
    React.createElement(SkuImageModal, {
      sku: 'ANARKALI-BLUE-L',
      productName: 'Blue Embroidered Anarkali Kurti',
      initialConfig: media,
      onClose: () => {},
      onSave: () => {},
      onRemove: () => {},
    })
  );

  assert.match(modalHtml, /Desktop/);
  assert.match(modalHtml, /Tablet/);
  assert.match(modalHtml, /Mobile/);
  assert.match(modalHtml, /Save Image &amp; Sizes/);
  assert.match(modalHtml, /Remove Image/);
});

