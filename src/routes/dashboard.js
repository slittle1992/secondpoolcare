'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const customers = db.all('customers');
  const properties = db.all('properties');
  const jobs = db.all('jobs');
  const invoices = db.all('invoices');

  const today = new Date().toISOString().slice(0, 10);
  const in7Days = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const upcomingJobs = jobs
    .filter((j) => j.status === 'scheduled' && j.scheduledDate.slice(0, 10) >= today)
    .sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate))
    .slice(0, 10);

  const jobsThisWeek = jobs.filter(
    (j) =>
      j.scheduledDate.slice(0, 10) >= today &&
      j.scheduledDate.slice(0, 10) <= in7Days &&
      j.status !== 'cancelled'
  ).length;

  const outstandingInvoices = invoices.filter((i) => i.status === 'sent' || i.status === 'overdue');
  const outstandingRevenue = outstandingInvoices.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const paidRevenue = invoices
    .filter((i) => i.status === 'paid')
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);

  res.json({
    counts: {
      customers: customers.length,
      properties: properties.length,
      jobs: jobs.length,
      openJobs: jobs.filter((j) => j.status === 'scheduled' || j.status === 'in_progress').length,
      jobsThisWeek,
    },
    revenue: {
      outstanding: outstandingRevenue,
      paid: paidRevenue,
      outstandingCount: outstandingInvoices.length,
    },
    upcomingJobs: upcomingJobs.map((j) => {
      const property = db.find('properties', j.propertyId);
      const customer = db.find('customers', j.customerId);
      return {
        ...j,
        propertyAddress: property ? property.address : '(deleted property)',
        customerName: customer ? customer.name : '(deleted customer)',
      };
    }),
  });
});

module.exports = router;
