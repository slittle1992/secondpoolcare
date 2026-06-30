'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

const STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled'];
const SERVICE_TYPES = ['pool', 'turf', 'both'];

function validate(body) {
  const errors = [];
  const property = body && body.propertyId ? db.find('properties', body.propertyId) : null;
  if (!body || typeof body.propertyId !== 'string' || !body.propertyId.trim()) {
    errors.push('propertyId is required');
  } else if (!property) {
    errors.push('propertyId does not match an existing property');
  }
  if (!body || typeof body.scheduledDate !== 'string' || !body.scheduledDate.trim()) {
    errors.push('scheduledDate is required (ISO date)');
  } else if (Number.isNaN(Date.parse(body.scheduledDate))) {
    errors.push('scheduledDate is not a valid date');
  }
  if (body && body.serviceType && !SERVICE_TYPES.includes(body.serviceType)) {
    errors.push(`serviceType must be one of ${SERVICE_TYPES.join(', ')}`);
  }
  if (body && body.status && !STATUSES.includes(body.status)) {
    errors.push(`status must be one of ${STATUSES.join(', ')}`);
  }
  if (body && body.price != null && Number.isNaN(Number(body.price))) {
    errors.push('price must be a number');
  }
  return { errors, property };
}

router.get('/', (req, res) => {
  let jobs = db.all('jobs');
  if (req.query.customerId) jobs = jobs.filter((j) => j.customerId === req.query.customerId);
  if (req.query.propertyId) jobs = jobs.filter((j) => j.propertyId === req.query.propertyId);
  if (req.query.status) jobs = jobs.filter((j) => j.status === req.query.status);
  // Sort upcoming first by scheduled date.
  jobs.sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate));
  res.json(jobs);
});

router.get('/:id', (req, res) => {
  const job = db.find('jobs', req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
});

router.post('/', (req, res) => {
  const { errors, property } = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { propertyId, scheduledDate, serviceType, status, assignedTech, recurrence, price, notes } =
    req.body;
  const job = db.insert('jobs', {
    propertyId,
    customerId: property.customerId,
    scheduledDate,
    serviceType: serviceType || property.serviceType || 'pool',
    status: status || 'scheduled',
    assignedTech: assignedTech || '',
    recurrence: recurrence || 'none', // none | weekly | biweekly | monthly
    price: price != null ? Number(price) : 0,
    notes: notes || '',
  });
  res.status(201).json(job);
});

router.put('/:id', (req, res) => {
  const { errors, property } = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { propertyId, scheduledDate, serviceType, status, assignedTech, recurrence, price, notes } =
    req.body;
  const updated = db.update('jobs', req.params.id, {
    propertyId,
    customerId: property.customerId,
    scheduledDate,
    serviceType: serviceType || property.serviceType || 'pool',
    status: status || 'scheduled',
    assignedTech: assignedTech || '',
    recurrence: recurrence || 'none',
    price: price != null ? Number(price) : 0,
    notes: notes || '',
  });
  if (!updated) return res.status(404).json({ error: 'Job not found' });
  res.json(updated);
});

router.patch('/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
  }
  const updated = db.update('jobs', req.params.id, { status });
  if (!updated) return res.status(404).json({ error: 'Job not found' });
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const removed = db.remove('jobs', req.params.id);
  if (!removed) return res.status(404).json({ error: 'Job not found' });
  res.status(204).end();
});

module.exports = router;
