import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsappQuoteUrl,
  validateQuoteRequest,
  WHATSAPP_QUOTE_NUMBER,
} from './quoteWhatsapp.ts';

test('validateQuoteRequest rejects missing or invalid fields', () => {
  const res = validateQuoteRequest({
    fullName: 'A',
    storeName: '',
    phone: '12345',
    monthlyOrders: '',
    goal: '',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.fullName);
  assert.ok(res.errors.storeName);
  assert.ok(res.errors.phone);
  assert.ok(res.errors.monthlyOrders);
  assert.ok(res.errors.goal);
});

test('validateQuoteRequest accepts valid seller inquiry', () => {
  const res = validateQuoteRequest({
    fullName: 'Prakash Zinzuvadiya',
    storeName: 'Avni Ethnic Wear',
    phone: '+91 98765 43210',
    monthlyOrders: '500 - 2,000 orders/mo',
    goal: 'Full CRM Setup & Profit Onboarding',
    notes: 'Need catalog winner and state return tracking.',
  });
  assert.equal(res.valid, true);
  assert.deepEqual(res.errors, {});
});

test('buildWhatsappQuoteUrl targets 919328588073 with encoded inquiry details', () => {
  const url = buildWhatsappQuoteUrl({
    fullName: 'Rohan Patel',
    storeName: 'Surat Sarees Hub',
    phone: '9876543210',
    monthlyOrders: '2,000 - 10,000 orders/mo',
    goal: 'Multi-Store Catalog & Return Analytics',
    notes: 'Track Gujarat and Maharashtra returns',
  });

  assert.ok(url.startsWith(`https://wa.me/${WHATSAPP_QUOTE_NUMBER}?text=`));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.match(decoded, /Name: Rohan Patel/);
  assert.match(decoded, /Store Name: Surat Sarees Hub/);
  assert.match(decoded, /Monthly Orders: 2,000 - 10,000 orders\/mo/);
  assert.match(decoded, /Track Gujarat and Maharashtra returns/);
});
