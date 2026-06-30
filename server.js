'use strict';

const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// API routes
app.use('/api/dashboard', require('./src/routes/dashboard'));
app.use('/api/customers', require('./src/routes/customers'));
app.use('/api/properties', require('./src/routes/properties'));
app.use('/api/jobs', require('./src/routes/jobs'));
app.use('/api/invoices', require('./src/routes/invoices'));

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Static frontend
app.use(express.static(path.join(__dirname, 'public')));

// 404 for unknown API routes
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Centralized error handler
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Pool & Turf CRM running at http://localhost:${PORT}`);
  });
}

module.exports = app;
