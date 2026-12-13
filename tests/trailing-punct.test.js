// Speech-to-text ends answers with a full stop; a name or bank name should not keep it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkField, trimEndPunct } from '../shared/numbers.js';

test('trimEndPunct drops trailing full stops, dandas and stray punctuation only', () => {
  assert.equal(trimEndPunct('Rahul Sharma.'), 'Rahul Sharma');
  assert.equal(trimEndPunct('HDFC Bank. '), 'HDFC Bank');
  assert.equal(trimEndPunct('राहुल शर्मा।'), 'राहुल शर्मा');
  assert.equal(trimEndPunct('Axis Bank!?'), 'Axis Bank');
  assert.equal(trimEndPunct('A. K. Verma'), 'A. K. Verma', 'initials inside stay');
  assert.equal(trimEndPunct(''), '');
});

test('name, bank and other short answers are saved without the full stop', () => {
  assert.deepEqual(checkField('name', 'Rahul Sharma.'), { ok: true, value: 'Rahul Sharma' });
  assert.deepEqual(checkField('name', 'राहुल शर्मा।'), { ok: true, value: 'राहुल शर्मा' });
  assert.deepEqual(checkField('issuer', 'HDFC Bank.'), { ok: true, value: 'HDFC Bank' });
  assert.deepEqual(checkField('paymentMode', 'UPI.'), { ok: true, value: 'UPI' });
  assert.equal(checkField('address', '14 Gandhi Nagar, Lucknow 226001.').value, '14 Gandhi Nagar, Lucknow 226001');
  assert.equal(checkField('bankComplaintNumber', 'SR 1234.').value, 'SR 1234');
  assert.equal(checkField('name', '.').ok, false, 'a lone full stop is not a name');
});

test('sentence answers keep their full stop', () => {
  assert.equal(checkField('reliefSought', 'Refund the late fee and GST.').value, 'Refund the late fee and GST.');
});
