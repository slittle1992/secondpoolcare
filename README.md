# Second Pool Care — Pool & Turf CRM

A lightweight CRM for a pool and turf field-service business. Track customers,
their service properties, scheduled jobs, and invoices from a single web app.

## Stack

- **Backend:** Node.js + Express (no native deps)
- **Storage:** flat JSON file (`data/db.json`), seeded from `data/seed.json` on first run
- **Frontend:** vanilla JS single-page app (no build step)

This keeps the project dependency-light and easy to run anywhere Node 20+ is available.

## Getting started

```bash
npm install
npm start            # http://localhost:3000
```

On first launch the app copies `data/seed.json` to `data/db.json` (gitignored)
so you start with a few example customers, properties, jobs, and an invoice.
Delete `data/db.json` any time to reset back to the seed.

```bash
npm test             # API smoke tests (node:test)
npm run dev          # auto-restart on file changes
```

Set `PORT` to change the port: `PORT=4000 npm start`.

## Features

- **Dashboard** — counts, weekly job load, outstanding vs. collected revenue, upcoming jobs.
- **Customers** — searchable list, detail view rolling up properties/jobs/invoices, cascade delete.
- **Properties** — service locations tied to a customer (pool / turf / both, size, gate code).
- **Jobs** — scheduling with status workflow (scheduled → in progress → completed / cancelled),
  recurrence, assigned tech, and price. Inline status changes.
- **Invoices** — per-customer billing; amount auto-sums linked jobs or can be set manually;
  status workflow (draft → sent → paid / overdue).

## API

All endpoints are JSON under `/api`.

| Method | Path | Description |
| ------ | ---- | ----------- |
| GET | `/api/dashboard` | Aggregated stats + upcoming jobs |
| GET/POST | `/api/customers` | List (with `?q=` search) / create |
| GET/PUT/DELETE | `/api/customers/:id` | Detail (with rollups) / update / cascade delete |
| GET/POST | `/api/properties` | List (`?customerId=`) / create |
| GET/PUT/DELETE | `/api/properties/:id` | Detail / update / delete (cascades jobs) |
| GET/POST | `/api/jobs` | List (`?customerId=`, `?propertyId=`, `?status=`) / create |
| GET/PUT/DELETE | `/api/jobs/:id` | Detail / update / delete |
| PATCH | `/api/jobs/:id/status` | Update status only |
| GET/POST | `/api/invoices` | List (`?customerId=`, `?status=`) / create |
| GET/PUT/DELETE | `/api/invoices/:id` | Detail (with jobs) / update / delete |
| PATCH | `/api/invoices/:id/status` | Update status only |

## Project layout

```
server.js            Express app + static hosting
src/db.js            JSON-file datastore with simple CRUD helpers
src/routes/          One router per resource (+ dashboard aggregator)
public/              Frontend SPA (index.html, app.js, styles.css)
data/seed.json       Example data (committed)
data/db.json         Live data (gitignored)
test/api.test.js     API smoke tests
```
