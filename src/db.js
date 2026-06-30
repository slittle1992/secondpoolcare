'use strict';

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SEED_PATH = path.join(DATA_DIR, 'seed.json');

const COLLECTIONS = ['customers', 'properties', 'jobs', 'invoices'];

function emptyDb() {
  return { customers: [], properties: [], jobs: [], invoices: [] };
}

function load() {
  // Live data lives in db.json (gitignored). On first run, copy the seed.
  if (!fs.existsSync(DB_PATH)) {
    let initial = emptyDb();
    if (fs.existsSync(SEED_PATH)) {
      try {
        initial = { ...emptyDb(), ...JSON.parse(fs.readFileSync(SEED_PATH, 'utf8')) };
      } catch (err) {
        console.error('Failed to parse seed.json, starting empty:', err.message);
      }
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    return { ...emptyDb(), ...JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) };
  } catch (err) {
    console.error('Failed to parse db.json, starting empty:', err.message);
    return emptyDb();
  }
}

let cache = load();

function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(cache, null, 2));
}

function assertCollection(name) {
  if (!COLLECTIONS.includes(name)) {
    throw new Error(`Unknown collection: ${name}`);
  }
}

let counter = 0;
function genId(prefix) {
  // Time-based + counter keeps ids sortable and unique within a process.
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}`;
}

function all(collection) {
  assertCollection(collection);
  return cache[collection].slice();
}

function find(collection, id) {
  assertCollection(collection);
  return cache[collection].find((row) => row.id === id) || null;
}

function where(collection, predicate) {
  assertCollection(collection);
  return cache[collection].filter(predicate);
}

function insert(collection, data) {
  assertCollection(collection);
  const prefix = collection.slice(0, 4);
  const row = { id: genId(prefix), createdAt: new Date().toISOString(), ...data };
  cache[collection].push(row);
  persist();
  return row;
}

function update(collection, id, patch) {
  assertCollection(collection);
  const row = find(collection, id);
  if (!row) return null;
  Object.assign(row, patch, { id: row.id, updatedAt: new Date().toISOString() });
  persist();
  return row;
}

function remove(collection, id) {
  assertCollection(collection);
  const before = cache[collection].length;
  cache[collection] = cache[collection].filter((row) => row.id !== id);
  const removed = cache[collection].length !== before;
  if (removed) persist();
  return removed;
}

// Test/maintenance helper — reload from disk (e.g. after external edits).
function reload() {
  cache = load();
}

module.exports = {
  DB_PATH,
  COLLECTIONS,
  all,
  find,
  where,
  insert,
  update,
  remove,
  reload,
};
