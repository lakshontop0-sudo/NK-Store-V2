import test from 'node:test';
import assert from 'node:assert/strict';
import { canManagePaymentRegion, validatePaymentDraft, validQrImage } from './paymentMethods.ts';
import { emptyPaymentDraft } from '../src/types/payment.ts';

test('regional role boundaries', () => {
  assert.equal(canManagePaymentRegion('india_owner', 'PK'), false);
  assert.equal(canManagePaymentRegion('pakistan_owner', 'IN'), false);
  assert.equal(canManagePaymentRegion('india_owner', 'IN'), true);
  assert.equal(canManagePaymentRegion('pakistan_owner', 'PK'), true);
  assert.equal(canManagePaymentRegion('super_admin', 'PK'), true);
  assert.equal(canManagePaymentRegion('super_admin', 'IN'), true);
});
test('enabled India UPI requires valid account and handle', () => {
  const d = {...emptyPaymentDraft('IN'), enabled:true, accountTitle:'Test owner',handle:'test@upi'};
  assert.equal(validatePaymentDraft('IN',d).handle,'test@upi');
  assert.throws(()=>validatePaymentDraft('IN',{...d,handle:'test'}));
  assert.throws(()=>validatePaymentDraft('IN',{...d,accountTitle:''}));
});
test('Pakistan cannot enable UPI and India cannot enable JazzCash', () => {
  assert.throws(()=>validatePaymentDraft('PK',{...emptyPaymentDraft('PK'),kind:'upi'}));
  assert.throws(()=>validatePaymentDraft('IN',{...emptyPaymentDraft('IN'),kind:'jazzcash'}));
});
test('India bank transfer requires IFSC and strips unrelated wallet fields', () => {
  const d={...emptyPaymentDraft('IN'),kind:'bank',enabled:true,accountTitle:'Test owner',bankName:'Test bank',accountNumber:'1234',ifsc:'TEST0123456',handle:'hidden@upi',iban:'ignored'};
  const result=validatePaymentDraft('IN',d);
  assert.equal(result.handle,'');
  assert.equal(result.iban,'');
  assert.throws(()=>validatePaymentDraft('IN',{...d,ifsc:'INVALID'}));
});
test('Pakistan bank transfer supports IBAN and branch', () => {
  const d={...emptyPaymentDraft('PK'),kind:'bank',enabled:true,accountTitle:'Test owner',bankName:'Test bank',accountNumber:'00001',iban:'PK00TEST0000000000000000',branch:'Test branch',ifsc:'IGNORE'};
  assert.equal(validatePaymentDraft('PK',d).branch,'Test branch');
  assert.equal(validatePaymentDraft('PK',d).ifsc,'');
  assert.throws(()=>validatePaymentDraft('PK',{...d,iban:'not-an-iban'}));
});
test('disabled draft allowed, enabled QR requires image', () => {
  assert.equal(validatePaymentDraft('PK',emptyPaymentDraft('PK')).enabled,false);
  assert.throws(()=>validatePaymentDraft('PK',{...emptyPaymentDraft('PK'),kind:'qr',enabled:true,accountTitle:'Test owner'}));
});
test('QR data accepts supported magic bytes only and rejects external URLs and SVG', () => {
  assert.equal(validQrImage('https://example.com/qr.png'),false);
  assert.equal(validQrImage('data:image/svg+xml;base64,AAAA'),false);
  assert.equal(validQrImage('data:image/png;base64,AAAA'),false);
  const pngHeader = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]).toString('base64');
  assert.equal(validQrImage('data:image/png;base64,'+pngHeader),true);
  assert.equal(validQrImage('data:image/png;base64,'+Buffer.alloc(300000).toString('base64')),false);
});
test('unexpected body fields rejected',()=>{
  assert.throws(()=>validatePaymentDraft('IN',{...emptyPaymentDraft('IN'),role:'super_admin'}));
});
