'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

const SERVICE_TYPES = ['pool', 'turf', 'both'];

function validate(body) {
  const errors = [];
  if (!body || typeof body.customerId !== 'string' || !body.customerId.trim()) {
    errors.push('customerId is required');
  } else if (!db.find('customers', body.customerId)) {
    errors.push('customerId does not match an existing customer');
  }
  if (!body || typeof body.address !== 'string' || !body.address.trim()) {
    errors.push('address is required');
  }
  if (body && body.serviceType && !SERVICE_TYPES.includes(body.serviceType)) {
    errors.push(`serviceType must be one of ${SERVICE_TYPES.join(', ')}`);
  }
  return errors;
}

router.get('/', (req, res) => {
  let properties = db.all('properties');
  if (req.query.customerId) {
    properties = properties.filter((p) => p.customerId === req.query.customerId);
  }
  res.json(properties);
});

router.get('/:id', (req, res) => {
  const property = db.find('properties', req.params.id);
  if (!property) return res.status(404).json({ error: 'Property not found' });
  res.json(property);
});

router.post('/', (req, res) => {
  const errors = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { customerId, address, serviceType, size, gateCode, notes } = req.body;
  const property = db.insert('properties', {
    customerId,
    address: address.trim(),
    serviceType: serviceType || 'pool',
    size: size || '',
    gateCode: gateCode || '',
    notes: notes || '',
  });
  res.status(201).json(property);
});

router.put('/:id', (req, res) => {
  const errors = validate(req.body);
  if (errors.length) return res.status(400).json({ errors });
  const { customerId, address, serviceType, size, gateCode, notes } = req.body;
  const updated = db.update('properties', req.params.id, {
    customerId,
    address: address.trim(),
    serviceType: serviceType || 'pool',
    size: size || '',
    gateCode: gateCode || '',
    notes: notes || '',
  });
  if (!updated) return res.status(404).json({ error: 'Property not found' });
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const removed = db.remove('properties', req.params.id);
  if (!removed) return res.status(404).json({ error: 'Property not found' });
  db.where('jobs', (j) => j.propertyId === req.params.id).forEach((j) =>
    db.remove('jobs', j.id)
  );
  res.status(204).end();
});

module.exports = router;
