// Run with Node 22.13+ from any directory. All data stays in memory.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { handle } from '../backend.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../drizzle/0000_ambitious_umar.sql', import.meta.url), 'utf8'));
const DB = {
  prepare(query) {
    const statement = db.prepare(query);
    return {
      bind(...args) {
        return {
          first: () => statement.get(...args) || null,
          all: () => ({ results: statement.all(...args) }),
          run: () => ({ meta: statement.run(...args) })
        };
      }
    };
  }
};
const owner = { userId: 'admin', email: 'admin@example.invalid' };
const member = { userId: 'applicant', email: 'member@example.invalid' };
const env = { DB, TRUST_EDITOR_EMAIL: owner.email, BUCKET: { get: async () => null } };
function call(user, path, body, method = body ? 'POST' : 'GET') {
  return handle(new Request('https://test.invalid/api/' + path, {
    method, headers: { 'X-Trust-Request': '1' }, body: JSON.stringify(body)
  }), env, user);
}
const form = {
  name: 'Test applicant', email: 'guest@example.invalid', consent: 'on',
  kind: 'Assistance', topic: 'Educational sponsorship', note: 'Sample school supplies request'
};
const submit = await call(member, 'requests', form);
assert.equal(submit.status, 201);
const receipt = await submit.json();
assert.equal(receipt.tracked, true);
const guest = await call(null, 'requests', { ...form, name: 'Guest 10%' });
assert.equal((await guest.json()).tracked, false);
for (let i = 0; i < 31; i++) {
  assert.equal((await call(null, 'requests', { ...form, kind: 'Volunteer', topic: 'Tutoring' })).status, 201);
}
db.exec("UPDATE requests SET created=1 WHERE kind='Assistance'");
const endpoint = 'office/requests/search';
const search = async filters => (await call(owner, endpoint, filters)).json();
assert.equal((await call(null, endpoint, {})).status, 403);
assert.equal((await call(member, endpoint, {})).status, 403);
assert.equal((await call(owner, endpoint, { offset: -1 })).status, 400);
assert.equal((await call(owner, endpoint, { status: 'Invalid' })).status, 400);
assert.equal((await search({})).items.length, 30);
assert.equal((await search({ offset: 30 })).items.length, 3);
assert.equal((await search({ query: '%' })).items.length, 1);
assert.equal((await search({ query: 'MEMBER@', kind: 'Assistance', status: 'Received' })).items.length, 1);
const { items: [item] } = await search({ query: receipt.reference });
assert.equal(item.email, member.email);
const path = 'office/requests/' + item.id;
const update = { updated: item.updated, status: 'Under review', reply: 'Please confirm your city.', document: '' };
assert.equal((await call(member, path, update, 'PUT')).status, 403);
const saved = await (await call(owner, path, update, 'PUT')).json();
assert.ok(saved.updated > item.updated);
assert.equal((await call(owner, path, update, 'PUT')).status, 409);
assert.equal((await search({ status: 'Under review' })).items.length, 1);
const dashboard = await (await call(member, 'member')).json();
assert.equal(dashboard.requests.length, 1);
assert.equal(dashboard.requests[0].reply, update.reply);
assert.equal((await (await call(owner, 'member')).json()).requests.length, 0);
const complete = { ...update, updated: saved.updated, status: 'Completed', reply: 'Supplies delivered.' };
assert.equal((await call(owner, path, complete, 'PUT')).status, 200);
assert.equal((await search({ status: 'Completed', query: 'delivered' })).items.length, 1);
const registration = await call(member, 'requests', {
  ...form, kind: 'Event registration', topic: 'Reading circle', note: 'Two attendees'
});
assert.equal(registration.status, 201);
assert.equal((await search({ kind: 'Event registration' })).items.length, 1);
const tracked = await (await call(member, 'member')).json();
assert.ok(tracked.requests.some(item => item.kind === 'Event registration' && item.topic === 'Reading circle'));
db.close();
console.log('Passed application submission, search, permission, reply and version checks.');
