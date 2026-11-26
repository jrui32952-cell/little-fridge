import test from 'node:test';
import assert from 'node:assert/strict';
import { reportApiFailure } from '../server/api-diagnostics.js';

test('API diagnostics never include raw credentials or request details', () => {
  const logs = [];
  const error = new Error('mongodb+srv://user:secret@example.invalid/database');
  error.code = 18;
  error.body = { name: 'private food' };
  reportApiFailure('POST', error, (...args) => logs.push(args));
  assert.deepEqual(logs, [['[fridge-api]', {
    operation: 'POST', code: 'DATABASE_AUTHENTICATION_FAILED'
  }]]);
  assert.equal(JSON.stringify(logs).includes('secret'), false);
  assert.equal(JSON.stringify(logs).includes('private food'), false);
});

test('missing configuration can be distinguished without reading its value', () => {
  const logs = [];
  reportApiFailure('GET inventory', { code: 'DATABASE_NOT_CONFIGURED' }, (...args) => logs.push(args));
  assert.equal(logs[0][1].code, 'DATABASE_NOT_CONFIGURED');
});
