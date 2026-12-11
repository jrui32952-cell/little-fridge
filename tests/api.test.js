import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandlers } from '../server/handlers.js';
import { quantityLabel } from '../public/options.js';
const id = '0123456789abcdef01234567';
const food = { name: 'Apple purée', quantity: 2, food_type: 'Puree', unit: 'pouch', location: 'Cupboard' };
const request = (method, body, suffix = '') => new Request(`http://localhost/api/fridge-item${suffix}`, { method, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
function fixture() {
  const records = new Map(); let connections = 0;
  const model = {
    find: (filter = {}) => ({ sort: () => ({ lean: async () => [...records.values()].filter(item => Object.entries(filter).every(([k, v]) => item[k] === v)) }) }),
    create: async fields => { const item = { ...fields, _id: id, createdAt: '2026-11-19T12:00:00Z', updatedAt: '2026-11-19T12:00:00Z' }; records.set(id, item); return item; },
    findByIdAndUpdate: async (key, update) => { if (!records.has(key)) return null; const item = { ...records.get(key), ...update.$set }; records.set(key, item); return item; },
    findByIdAndDelete: async key => { const item = records.get(key); records.delete(key); return item; }
  };
  return { ...createHandlers({ connect: async () => { connections++; }, model }), records, connections: () => connections };
}
test('five-field lifecycle preserves IDs and creation time, then removes the selected record', async () => {
  const f = fixture();
  assert.deepEqual(await (await f.list(new Request('http://localhost/api/fridge-items'))).json(), []);
  let response = await f.item(request('POST', { ...food, name: '  Apple purée  ', quantity: '2', _id: 'ignored', createdAt: 'fake', secret: 'ignore' }));
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.equal(created.name, 'Apple purée'); assert.equal(created.quantity, 2); assert.equal(created._id, id);
  assert.equal(created.unit, 'pouch'); assert.equal(created.food_type, 'Puree'); assert.equal(created.location, 'Cupboard'); assert.equal(created.secret, undefined);
  response = await f.item(request('PUT', { ...food, quantity: 6, unit: 'cube', location: 'Freezer' }, `?id=${id}`));
  assert.equal(response.status, 200); const updated = await response.json();
  assert.equal(updated.quantity, 6); assert.equal(updated.unit, 'cube'); assert.equal(updated.location, 'Freezer');
  assert.equal(updated.createdAt, '2026-11-19T12:00:00Z');
  assert.equal((await (await f.list(new Request('http://localhost/api/fridge-items'))).json()).length, 1);
  assert.equal((await f.item(request('DELETE', undefined, `?id=${id}`))).status, 200);
  assert.equal(f.records.size, 0);
  assert.equal((await f.item(request('DELETE', undefined, `?id=${id}`))).status, 404);
  assert.equal((await f.item(request('PUT', food, `?id=${id}`))).status, 404);
});
test('invalid or missing fields are rejected before connecting', async () => {
  const f = fixture();
  const invalid = [
    ...['name', 'quantity', 'food_type', 'unit', 'location'].map(key => { const body = { ...food }; delete body[key]; return body; }),
    ...['', ' ', 'x'.repeat(121), true, ['Food']].map(name => ({ ...food, name })),
    ...[-1, 1.5, 1000, '', ' ', true, null].map(quantity => ({ ...food, quantity })),
    { ...food, food_type: 'Baby-safe' }, { ...food, unit: 'kg' }, { ...food, location: 'Recommended' }, [], null, '{bad'
  ];
  for (const body of invalid) assert.equal((await f.item(request('POST', body))).status, 400, JSON.stringify(body));
  for (const suffix of ['', '?id=wrong']) assert.equal((await f.item(request('DELETE', undefined, suffix))).status, 400);
  assert.equal(f.connections(), 0);
});
test('read query filters food type and location without accepting arbitrary query operators', async () => {
  const f = fixture(); await f.item(request('POST', food));
  const read = async suffix => (await f.list(new Request(`http://localhost/api/fridge-items${suffix}`))).json();
  assert.equal((await read('?food_type=Puree&location=Cupboard')).length, 1);
  assert.equal((await read('?location=Freezer')).length, 0);
  for (const suffix of ['?food_type=Unknown', '?location=', '?food_type=%7B%22%24ne%22%3Anull%7D']) {
    assert.equal((await f.list(new Request(`http://localhost/api/fridge-items${suffix}`))).status, 400);
  }
});
test('legacy records remain readable and require real details when edited', async () => {
  const f = fixture(); f.records.set(id, { _id: id, name: 'Earlier food', quantity: 1 });
  const legacy = (await (await f.list(new Request('http://localhost/api/fridge-items'))).json())[0];
  assert.equal(legacy.unit, undefined); assert.equal(legacy.food_type, undefined); assert.equal(legacy.location, undefined);
  assert.equal((await f.item(request('PUT', { name: 'Earlier food', quantity: 2 }, `?id=${id}`))).status, 400);
  assert.equal((await f.item(request('PUT', { ...food, name: 'Earlier food' }, `?id=${id}`))).status, 200);
});
test('database failure gives a safe 503 and unsupported methods include Allow', async () => {
  const handlers = createHandlers({ connect: async () => { throw new Error('private-credential'); } });
  const response = await handlers.item(request('POST', food));
  assert.equal(response.status, 503); assert.ok(!(await response.text()).includes('private-credential'));
  assert.equal((await handlers.list(new Request('http://localhost/api/fridge-items'))).status, 503);
  assert.equal((await handlers.item(request('GET'))).headers.get('Allow'), 'POST, PUT, DELETE');
  assert.equal((await handlers.list(request('POST', {}))).status, 405);
});
test('quantity labels preserve unknown units rather than inventing them', () => {
  assert.equal(quantityLabel(1, 'jar'), '1 jar'); assert.equal(quantityLabel(3, 'pouch'), '3 pouches');
  assert.equal(quantityLabel(1, undefined), '1 · unit not recorded');
});

 test('zero quantity retains the record and optional photo fields round trip',async()=>{
 const f=fixture(); const photo='data:image/jpeg;base64,YWJj';
 const r=await f.item(request('POST',{...food,quantity:0,photo,recipient:'Mia',note:'Upper shelf',preparedOn:'2026-12-10'}));
 assert.equal(r.status,201);const saved=await r.json();assert.equal(saved.quantity,0);assert.equal(saved.photo,photo);assert.equal(f.records.size,1);
 assert.equal((await f.item(request('POST',{...food,photo:'javascript:alert(1)'}))).status,400);
 });
