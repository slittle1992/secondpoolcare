'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

const STATUSES = ['draft', 'sent', 'paid', 'overdue'];

function validate(body) {
  const errors = [];
  if (!body || typeof body.customerId !== 'string' || !body.customerId.trim()) {
    errors.push('customerId is required');
  } else if (!db.find('customers', body.customerId)) {
    errors.push('customerId does not match an existing customer');
  }
  if (body && body.status && !STATUSES.includes(body.status)) {
    errors.push(`status must be one of ${STATUSES.join(', ')}`);
  }
  if (body && !Array.isArray(body.jobIds || [])) {
    errors.push('jobIds must be an array');
  }
  return errors;
}

// Sum the price of the linked jobs (or use an explicit amount override).
function computeAmount(jobIds, amountOverride) {
  if (amountOverride != null && !Number.isNaN(Number(amountOverride))) {
    return Number(amountOverride);
  }
  return (jobIds || []).reduce((sum, id) => {
    const job = db.find('jobs', id);
    return sum + (job ? Number(job.price) || 0 : 0);
  }, 0);
}

router.get('/', (req, res) => {
  let invoices = db.all('invoices');
  if (req.query.customerId) invoices = invoices.filter((i) => i.customerId === req.query.customerId);
  if (req.query.status) invoices = invoices.filter((i) => i.status === req.query.status);
  res.json(invoices);
});

router.get('/:id', (req, res) => {
  const invoice = db.find('invoices', req.params.id);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  const jobs = (invoice.jobIds || []).map((id) => db.find('jobs', id)).filter(Boolean);
  res.json({ ...invoice, jobs });
});

router.post('/', (req, res) => {
  const errors = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { customerId, jobIds, amount, status, dueDate, notes } = req.body;
  const invoice = db.insert('invoices', {
    customerId,
    jobIds: jobIds || [],
    amount: computeAmount(jobIds, amount),
    status: status || 'draft',
    issuedDate: new Date().toISOString().slice(0, 10),
    dueDate: dueDate || '',
    notes: notes || '',
  });
  res.status(201).json(invoice);
});

router.put('/:id', (req, res) => {
  const errors = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { customerId, jobIds, amount, status, dueDate, notes } = req.body;
  const updated = db.update('invoices', req.params.id, {
    customerId,
    jobIds: jobIds || [],
    amount: computeAmount(jobIds, amount),
    status: status || 'draft',
    dueDate: dueDate || '',
    notes: notes || '',
  });
  if (!updated) return res.status(404).json({ error: 'Invoice not found' });
  res.json(updated);
});

router.patch('/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
  }
  const updated = db.update('invoices', req.params.id, { status });
  if (!updated) return res.status(404).json({ error: 'Invoice not found' });
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const removed = db.remove('invoices', req.params.id);
  if (!removed) return res.status(404).json({ error: 'Invoice not found' });
  res.status(204).end();
});

module.exports = router;
