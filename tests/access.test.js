import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { createAuthenticator } from '../server/auth.js';
import { createProtectedHandlers } from '../server/access.js';
import list from '../netlify/functions/fridge-items.js';
import item from '../netlify/functions/fridge-item.js';
import session from '../netlify/functions/session.js';
const A = 'aaaaaaaaaaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbbbbbbbbbb', ID = 'cccccccccccccccccccccccc';
const food = { name: 'Soup', quantity: 2, food_type: 'Other', unit: 'container', location: 'Fridge' };
const request = (method = 'GET', body, home = A, path = '/api/fridge-item?id=' + ID) => new Request('http://localhost' + path, { method, headers: { 'X-Household-ID': home, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });

test('production endpoints reject absent or malformed bearer tokens before database access', async () => {
  for (const handler of [list, item, session]) {
    for (const token of ['', 'Bearer invalid']) {
      const response = await handler(new Request('http://localhost/api/test', { headers: { Authorization: token } }));
      assert.equal(response.status, 401);
      assert.match((await response.json()).error, /Authentication/);
    }
  }
});

test('JWT verifier checks signature, expiry, issuer, audience, SPA client and human identity', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const config = { domain: 'test.ca.auth0.com', audience: 'https://little-fridge/api', clientId: 'spa-test' };
  const verify = createAuthenticator(config, publicKey);
  const sign = async (override = {}, key = privateKey) => new SignJWT({ sub: 'auth0|one', azp: config.clientId, iss: 'https://test.ca.auth0.com/', aud: config.audience, exp: Math.floor(Date.now()/1000)+120, ...override }).setProtectedHeader({ alg: 'RS256' }).sign(key);
  const identify = async token => verify(new Request('http://localhost', { headers: { Authorization: 'Bearer ' + token } }));
  assert.deepEqual(await identify(await sign()), { sub: 'auth0|one' });
  for (const override of [{ iss: 'https://wrong.auth0.com/' }, { aud: 'wrong' }, { exp: 1 }, { azp: 'other-app' }, { sub: 'machine@clients' }, { sub: '' }]) assert.equal(await identify(await sign(override)), null);
  const wrongKey = await generateKeyPair('RS256');
  assert.equal(await identify(await sign({}, wrongKey.privateKey)), null);
});

function fixture(role = 'caregiver') {
  const records = [{ ...food, _id: ID, householdId: B }];
  let queries = [], connected = 0;
  const model = {
    find: filter => ({ sort: () => ({ lean: async () => { queries.push(filter); return records.filter(record => Object.entries(filter).every(([key,value]) => record[key] === value)); } }) }),
    create: async fields => { records.push(fields); return fields; },
    findOneAndUpdate: async (filter, update) => { queries.push(filter); const found = records.find(record => record._id === filter._id && record.householdId === filter.householdId); if (found) Object.assign(found, update.$set); return found; },
    findOneAndDelete: async filter => { queries.push(filter); const index = records.findIndex(record => record._id === filter._id && record.householdId === filter.householdId); return index < 0 ? null : records.splice(index,1)[0]; }
  };
  const households = { findOne: filter => ({ lean: async () => filter._id === A && filter['members.sub'] === 'auth0|one' ? { _id: A, members: [{ sub: 'auth0|one', role }] } : null }) };
  const handlers = createProtectedHandlers({ identify: async () => ({ sub: 'auth0|one' }), connect: async () => { connected++; }, model, households });
  return { handlers, records, queries, get connected() { return connected; } };
}
test('caregiver reads only household records and cannot inject household or admin role', async () => {
  const f = fixture();
  assert.deepEqual(await (await f.handlers.list(request('GET'))).json(), []);
  const response = await f.handlers.item(request('POST', { ...food, householdId: B, role: 'admin' }));
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.householdId, A); assert.equal(saved.role, undefined);
  assert.equal((await f.handlers.item(request('DELETE'))).status, 403);
  assert.equal(f.records[0].householdId, B);
});
test('administrator cannot update or delete records belonging to a different household', async () => {
  const f = fixture('admin');
  for (const method of ['PUT','DELETE']) assert.equal((await f.handlers.item(request(method, method === 'PUT' ? food : undefined))).status, 404);
  assert.equal(f.records.length,1); assert.equal(f.records[0].quantity,2);
  assert.ok(f.queries.every(query => query.householdId === A));
});
test('unknown household is denied and anonymous request never connects to database', async () => {
  const f = fixture();
  assert.equal((await f.handlers.list(request('GET',undefined,B))).status,403);
  let connects = 0;
  const handlers = createProtectedHandlers({ identify: async () => null, connect: async () => { connects++; } });
  assert.equal((await handlers.list(request())).status,401); assert.equal(connects,0);
});
