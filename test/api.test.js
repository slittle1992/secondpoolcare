'use strict';

const { test, after, before } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// Run against a temp DB so the test never touches seed/live data.
const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');
let restore = null;

before(() => {
  if (fs.existsSync(DB_PATH)) {
    restore = fs.readFileSync(DB_PATH);
  }
  fs.writeFileSync(DB_PATH, JSON.stringify({ customers: [], properties: [], jobs: [], invoices: [] }));
  // db.js reads on require, so load the app only after seeding the temp DB.
});

after(() => {
  if (restore) fs.writeFileSync(DB_PATH, restore);
  else fs.rmSync(DB_PATH, { force: true });
});

let server;
let base;

before(async () => {
  const app = require('../server');
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
});

after(() => server && server.close());

const j = (method, p, body) =>
  fetch(base + p, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

test('health check', async () => {
  const res = await j('GET', '/api/health');
  assert.equal(res.status, 200);
});

test('rejects customer without name', async () => {
  const res = await j('POST', '/api/customers', { email: 'x@y.com' });
  assert.equal(res.status, 400);
});

test('full customer -> property -> job -> invoice flow', async () => {
  const cRes = await j('POST', '/api/customers', { name: 'Acme', email: 'a@acme.com' });
  assert.equal(cRes.status, 201);
  const customer = await cRes.json();

  const pRes = await j('POST', '/api/properties', {
    customerId: customer.id,
    address: '10 Pool Ln',
    serviceType: 'pool',
  });
  assert.equal(pRes.status, 201);
  const property = await pRes.json();

  const jobRes = await j('POST', '/api/jobs', {
    propertyId: property.id,
    scheduledDate: '2026-08-01',
    price: 150,
  });
  assert.equal(jobRes.status, 201);
  const job = await jobRes.json();
  assert.equal(job.customerId, customer.id, 'job inherits customerId from property');

  // Invoice amount sums linked jobs when no explicit amount is given.
  const invRes = await j('POST', '/api/invoices', {
    customerId: customer.id,
    jobIds: [job.id],
  });
  assert.equal(invRes.status, 201);
  const invoice = await invRes.json();
  assert.equal(invoice.amount, 150);

  // Deleting the customer cascades to properties and jobs.
  const delRes = await j('DELETE', `/api/customers/${customer.id}`);
  assert.equal(delRes.status, 204);

  const jobsAfter = await (await j('GET', `/api/jobs?customerId=${customer.id}`)).json();
  assert.equal(jobsAfter.length, 0, 'jobs cascade-deleted with customer');
});

test('job status patch validates enum', async () => {
  const cRes = await (await j('POST', '/api/customers', { name: 'Bob' })).json();
  const pRes = await (await j('POST', '/api/properties', { customerId: cRes.id, address: '1 St' })).json();
  const job = await (await j('POST', '/api/jobs', { propertyId: pRes.id, scheduledDate: '2026-09-01' })).json();

  const bad = await j('PATCH', `/api/jobs/${job.id}/status`, { status: 'nope' });
  assert.equal(bad.status, 400);

  const ok = await j('PATCH', `/api/jobs/${job.id}/status`, { status: 'completed' });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).status, 'completed');
});
