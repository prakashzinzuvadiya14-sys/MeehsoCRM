import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_SELLER_EMAILS,
  isAllowedSellerEmail,
  normalizeEmail,
} from './authAccess.ts';

test('allows exact configured admin/seller emails', () => {
  assert.equal(ALLOWED_SELLER_EMAILS.length, 2);
  assert.equal(isAllowedSellerEmail('prakashzinzuvadiya14@gmail.com'), true);
  assert.equal(isAllowedSellerEmail('zinzuvadiyap50@gmail.com'), true);
});

test('normalizes whitespace and case for allowed emails', () => {
  assert.equal(normalizeEmail('  PrakashZinzuvadiya14@GMAIL.COM '), 'prakashzinzuvadiya14@gmail.com');
  assert.equal(isAllowedSellerEmail('  PrakashZinzuvadiya14@GMAIL.COM  '), true);
  assert.equal(isAllowedSellerEmail('ZinzuvadiyaP50@Gmail.Com'), true);
});

test('rejects unauthorized, empty, null, or malformed emails', () => {
  assert.equal(isAllowedSellerEmail('someoneelse@gmail.com'), false);
  assert.equal(isAllowedSellerEmail('prakashzinzuvadiya14@yahoo.com'), false);
  assert.equal(isAllowedSellerEmail('admin@meesho.com'), false);
  assert.equal(isAllowedSellerEmail(''), false);
  assert.equal(isAllowedSellerEmail('   '), false);
  assert.equal(isAllowedSellerEmail(null), false);
  assert.equal(isAllowedSellerEmail(undefined), false);
});
