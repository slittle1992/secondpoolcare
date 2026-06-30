'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

function validate(body) {
  const errors = [];
  if (!body || typeof body.name !== 'string' || !body.name.trim()) {
    errors.push('name is required');
  }
  if (body && body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    errors.push('email is invalid');
  }
  return errors;
}

router.get('/', (req, res) => {
  const q = (req.query.q || '').toString().toLowerCase().trim();
  let customers = db.all('customers');
  if (q) {
    customers = customers.filter((c) =>
      [c.name, c.email, c.phone, c.address]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    );
  }
  res.json(customers);
});

router.get('/:id', (req, res) => {
  const customer = db.find('customers', req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const properties = db.where('properties', (p) => p.customerId === customer.id);
  const jobs = db.where('jobs', (j) => j.customerId === customer.id);
  const invoices = db.where('invoices', (i) => i.customerId === customer.id);
  res.json({ ...customer, properties, jobs, invoices });
});

router.post('/', (req, res) => {
  const errors = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { name, email, phone, address, notes } = req.body;
  const customer = db.insert('customers', {
    name: name.trim(),
    email: email || '',
    phone: phone || '',
    address: address || '',
    notes: notes || '',
  });
  res.status(201).json(customer);
});

router.put('/:id', (req, res) => {
  const errors = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { name, email, phone, address, notes } = req.body;
  const updated = db.update('customers', req.params.id, {
    name: name.trim(),
    email: email || '',
    phone: phone || '',
    address: address || '',
    notes: notes || '',
  });
  if (!updated) return res.status(404).json({ error: 'Customer not found' });
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const removed = db.remove('customers', req.params.id);
  if (!removed) return res.status(404).json({ error: 'Customer not found' });
  // Cascade: drop the customer's properties, jobs, and invoices.
  db.where('properties', (p) => p.customerId === req.params.id).forEach((p) =>
    db.remove('properties', p.id)
  );
  db.where('jobs', (j) => j.customerId === req.params.id).forEach((j) =>
    db.remove('jobs', j.id)
  );
  db.where('invoices', (i) => i.customerId === req.params.id).forEach((i) =>
    db.remove('invoices', i.id)
  );
  res.status(204).end();
});

module.exports = router;
