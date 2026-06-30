'use strict';

// ---------- API helper ----------
const api = {
  async req(method, url, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.errors ? data.errors.join(', ') : data.error || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return data;
  },
  get(url) { return this.req('GET', url); },
  post(url, body) { return this.req('POST', url, body); },
  put(url, body) { return this.req('PUT', url, body); },
  patch(url, body) { return this.req('PATCH', url, body); },
  del(url) { return this.req('DELETE', url); },
};

// ---------- small DOM utils ----------
const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
};

const fmtMoney = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) => {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(message, isError = false) {
  const node = document.getElementById('toast');
  node.textContent = message;
  node.className = 'toast' + (isError ? ' error' : '');
  node.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { node.hidden = true; }, 3000);
}

// ---------- Modal ----------
const modal = {
  open(title, fields, onSubmit, values = {}) {
    document.getElementById('modal-title').textContent = title;
    const form = document.getElementById('modal-form');
    form.innerHTML = '';
    const errorBox = el('p', { class: 'form-error', style: 'display:none' });

    const inputs = {};
    for (const f of fields) {
      const wrap = el('div', { class: 'field' });
      wrap.append(el('label', {}, f.label + (f.required ? ' *' : '')));
      let input;
      if (f.type === 'select') {
        input = el('select', { name: f.name });
        for (const opt of f.options) {
          input.append(el('option', { value: opt.value, ...(values[f.name] === opt.value || (!values[f.name] && opt.value === f.default) ? { selected: 'selected' } : {}) }, opt.label));
        }
      } else if (f.type === 'textarea') {
        input = el('textarea', { name: f.name }, values[f.name] || '');
      } else {
        input = el('input', { name: f.name, type: f.type || 'text', value: values[f.name] != null ? values[f.name] : '' });
        if (f.step) input.setAttribute('step', f.step);
        if (f.placeholder) input.setAttribute('placeholder', f.placeholder);
      }
      inputs[f.name] = input;
      wrap.append(input);
      form.append(wrap);
    }
    form.append(errorBox);
    form.append(
      el('div', { class: 'form-actions' }, [
        el('button', { type: 'button', class: 'btn secondary', onclick: () => modal.close() }, 'Cancel'),
        el('button', { type: 'submit', class: 'btn' }, 'Save'),
      ])
    );

    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = {};
      for (const [name, input] of Object.entries(inputs)) data[name] = input.value;
      try {
        await onSubmit(data);
        modal.close();
      } catch (err) {
        errorBox.textContent = err.message;
        errorBox.style.display = 'block';
      }
    };

    document.getElementById('modal-backdrop').hidden = false;
  },
  close() {
    document.getElementById('modal-backdrop').hidden = true;
  },
};

document.getElementById('modal-close').addEventListener('click', () => modal.close());
document.getElementById('modal-backdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modal-backdrop') modal.close();
});

async function confirmDelete(message, doDelete) {
  if (!window.confirm(message)) return;
  try {
    await doDelete();
    toast('Deleted');
    router.render();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------- Views ----------
const SERVICE_OPTIONS = [
  { value: 'pool', label: 'Pool' },
  { value: 'turf', label: 'Turf' },
  { value: 'both', label: 'Both' },
];
const JOB_STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];
const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'One-time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Bi-weekly' },
  { value: 'monthly', label: 'Monthly' },
];
const INVOICE_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
];

const badge = (value, label) => el('span', { class: `badge ${value}` }, label || value);

function viewHeader(title, actionLabel, onAction, extra) {
  const right = el('div', { style: 'display:flex; gap:0.6rem; align-items:center;' });
  if (extra) right.append(extra);
  if (actionLabel) right.append(el('button', { class: 'btn', onclick: onAction }, actionLabel));
  return el('div', { class: 'view-header' }, [el('h2', {}, title), right]);
}

function emptyState(text) {
  return el('div', { class: 'panel' }, el('div', { class: 'empty' }, text));
}

// ---------- Dashboard ----------
async function renderDashboard(root) {
  const data = await api.get('/api/dashboard');
  root.append(viewHeader('Dashboard'));

  const stats = el('div', { class: 'stats' }, [
    statCard('Customers', data.counts.customers),
    statCard('Properties', data.counts.properties),
    statCard('Open jobs', data.counts.openJobs),
    statCard('Jobs this week', data.counts.jobsThisWeek),
    statCard('Outstanding', fmtMoney(data.revenue.outstanding), 'warn'),
    statCard('Collected', fmtMoney(data.revenue.paid), 'money'),
  ]);
  root.append(stats);

  const panel = el('div', { class: 'panel' });
  panel.append(el('h3', {}, 'Upcoming jobs'));
  if (!data.upcomingJobs.length) {
    panel.append(el('div', { class: 'empty' }, 'No upcoming scheduled jobs.'));
  } else {
    const table = el('table');
    table.append(el('thead', {}, el('tr', {}, [
      th('Date'), th('Customer'), th('Property'), th('Service'), th('Tech'), th('Price'),
    ])));
    const tbody = el('tbody');
    for (const j of data.upcomingJobs) {
      tbody.append(el('tr', {}, [
        td(fmtDate(j.scheduledDate)),
        td(j.customerName),
        td(j.propertyAddress),
        td(badge(j.serviceType)),
        td(j.assignedTech || '—'),
        td(fmtMoney(j.price)),
      ]));
    }
    table.append(tbody);
    panel.append(table);
  }
  root.append(panel);
}

const statCard = (label, value, cls = '') =>
  el('div', { class: 'stat' }, [
    el('div', { class: 'label' }, label),
    el('div', { class: `value ${cls}` }, value),
  ]);
const th = (t, cls) => el('th', cls ? { class: cls } : {}, t);
const td = (content, cls) => el('td', cls ? { class: cls } : {}, content);

// ---------- Customers ----------
let customerSearch = '';
async function renderCustomers(root) {
  const search = el('input', {
    class: 'search', type: 'search', placeholder: 'Search customers…', value: customerSearch,
    oninput: (e) => { customerSearch = e.target.value; debouncedReload(); },
  });
  root.append(viewHeader('Customers', '+ New customer', () => customerForm(), search));

  const customers = await api.get('/api/customers' + (customerSearch ? `?q=${encodeURIComponent(customerSearch)}` : ''));
  if (!customers.length) { root.append(emptyState('No customers yet. Add your first one.')); return; }

  const table = el('table');
  table.append(el('thead', {}, el('tr', {}, [
    th('Name'), th('Phone'), th('Email', 'hide-sm'), th('Address', 'hide-sm'), th(''),
  ])));
  const tbody = el('tbody');
  for (const c of customers) {
    tbody.append(el('tr', {}, [
      td(el('button', { class: 'link', onclick: () => customerDetail(c.id) }, c.name)),
      td(c.phone || '—'),
      td(c.email || '—', 'hide-sm'),
      td(c.address || '—', 'hide-sm'),
      td(el('div', { class: 'row-actions' }, [
        el('button', { class: 'btn small secondary', onclick: () => customerForm(c) }, 'Edit'),
        el('button', { class: 'btn small danger', onclick: () => confirmDelete(`Delete ${c.name} and all their properties, jobs & invoices?`, () => api.del(`/api/customers/${c.id}`)) }, 'Delete'),
      ])),
    ]));
  }
  table.append(tbody);
  root.append(el('div', { class: 'panel' }, table));
}

function customerForm(existing) {
  modal.open(
    existing ? 'Edit customer' : 'New customer',
    [
      { name: 'name', label: 'Name', required: true },
      { name: 'phone', label: 'Phone' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'address', label: 'Address' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    async (data) => {
      if (existing) await api.put(`/api/customers/${existing.id}`, data);
      else await api.post('/api/customers', data);
      toast('Customer saved');
      router.render();
    },
    existing || {}
  );
}

async function customerDetail(id) {
  const c = await api.get(`/api/customers/${id}`);
  const root = document.getElementById('app');
  root.innerHTML = '';
  root.append(el('div', { class: 'view-header' }, [
    el('h2', {}, c.name),
    el('button', { class: 'btn secondary', onclick: () => router.go('customers') }, '← Back'),
  ]));

  const info = el('div', { class: 'panel', style: 'margin-bottom:1.5rem;' });
  info.append(el('h3', {}, 'Contact'));
  const body = el('div', { style: 'padding:1rem 1.2rem; display:grid; gap:0.4rem;' });
  body.append(el('div', {}, [el('span', { class: 'muted' }, 'Phone: '), c.phone || '—']));
  body.append(el('div', {}, [el('span', { class: 'muted' }, 'Email: '), c.email || '—']));
  body.append(el('div', {}, [el('span', { class: 'muted' }, 'Address: '), c.address || '—']));
  if (c.notes) body.append(el('div', {}, [el('span', { class: 'muted' }, 'Notes: '), c.notes]));
  info.append(body);
  root.append(info);

  // Properties
  const propPanel = el('div', { class: 'panel', style: 'margin-bottom:1.5rem;' });
  propPanel.append(el('h3', {}, `Properties (${c.properties.length})`));
  if (c.properties.length) {
    const t = el('table');
    t.append(el('thead', {}, el('tr', {}, [th('Address'), th('Service'), th('Size')])));
    const tb = el('tbody');
    for (const p of c.properties) tb.append(el('tr', {}, [td(p.address), td(badge(p.serviceType)), td(p.size || '—')]));
    t.append(tb); propPanel.append(t);
  } else propPanel.append(el('div', { class: 'empty' }, 'No properties.'));
  root.append(propPanel);

  // Jobs
  const jobPanel = el('div', { class: 'panel', style: 'margin-bottom:1.5rem;' });
  jobPanel.append(el('h3', {}, `Jobs (${c.jobs.length})`));
  if (c.jobs.length) {
    const t = el('table');
    t.append(el('thead', {}, el('tr', {}, [th('Date'), th('Service'), th('Status'), th('Price')])));
    const tb = el('tbody');
    for (const j of c.jobs.sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate)))
      tb.append(el('tr', {}, [td(fmtDate(j.scheduledDate)), td(badge(j.serviceType)), td(badge(j.status, j.status.replace('_', ' '))), td(fmtMoney(j.price))]));
    t.append(tb); jobPanel.append(t);
  } else jobPanel.append(el('div', { class: 'empty' }, 'No jobs.'));
  root.append(jobPanel);

  // Invoices
  const invPanel = el('div', { class: 'panel' });
  invPanel.append(el('h3', {}, `Invoices (${c.invoices.length})`));
  if (c.invoices.length) {
    const t = el('table');
    t.append(el('thead', {}, el('tr', {}, [th('Issued'), th('Due'), th('Amount'), th('Status')])));
    const tb = el('tbody');
    for (const i of c.invoices) tb.append(el('tr', {}, [td(fmtDate(i.issuedDate)), td(fmtDate(i.dueDate)), td(fmtMoney(i.amount)), td(badge(i.status))]));
    t.append(tb); invPanel.append(t);
  } else invPanel.append(el('div', { class: 'empty' }, 'No invoices.'));
  root.append(invPanel);
}

// ---------- Properties ----------
async function renderProperties(root) {
  const [properties, customers] = await Promise.all([
    api.get('/api/properties'),
    api.get('/api/customers'),
  ]);
  const custName = (cid) => (customers.find((c) => c.id === cid) || {}).name || '(unknown)';

  root.append(viewHeader('Properties', '+ New property', () => propertyForm(null, customers)));
  if (!properties.length) { root.append(emptyState('No properties yet.')); return; }

  const table = el('table');
  table.append(el('thead', {}, el('tr', {}, [
    th('Address'), th('Customer'), th('Service'), th('Size', 'hide-sm'), th(''),
  ])));
  const tbody = el('tbody');
  for (const p of properties) {
    tbody.append(el('tr', {}, [
      td(p.address),
      td(custName(p.customerId)),
      td(badge(p.serviceType)),
      td(p.size || '—', 'hide-sm'),
      td(el('div', { class: 'row-actions' }, [
        el('button', { class: 'btn small secondary', onclick: () => propertyForm(p, customers) }, 'Edit'),
        el('button', { class: 'btn small danger', onclick: () => confirmDelete('Delete this property and its jobs?', () => api.del(`/api/properties/${p.id}`)) }, 'Delete'),
      ])),
    ]));
  }
  table.append(tbody);
  root.append(el('div', { class: 'panel' }, table));
}

function propertyForm(existing, customers) {
  if (!customers.length) { toast('Add a customer first', true); return; }
  modal.open(
    existing ? 'Edit property' : 'New property',
    [
      { name: 'customerId', label: 'Customer', type: 'select', required: true,
        options: customers.map((c) => ({ value: c.id, label: c.name })) },
      { name: 'address', label: 'Address', required: true },
      { name: 'serviceType', label: 'Service type', type: 'select', default: 'pool', options: SERVICE_OPTIONS },
      { name: 'size', label: 'Size', placeholder: 'e.g. 15,000 gal' },
      { name: 'gateCode', label: 'Gate code' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    async (data) => {
      if (existing) await api.put(`/api/properties/${existing.id}`, data);
      else await api.post('/api/properties', data);
      toast('Property saved');
      router.render();
    },
    existing || {}
  );
}

// ---------- Jobs ----------
let jobStatusFilter = '';
async function renderJobs(root) {
  const [jobs, properties, customers] = await Promise.all([
    api.get('/api/jobs' + (jobStatusFilter ? `?status=${jobStatusFilter}` : '')),
    api.get('/api/properties'),
    api.get('/api/customers'),
  ]);
  const custName = (cid) => (customers.find((c) => c.id === cid) || {}).name || '(unknown)';
  const propAddr = (pid) => (properties.find((p) => p.id === pid) || {}).address || '(unknown)';

  const filter = el('select', {
    class: 'search', onchange: (e) => { jobStatusFilter = e.target.value; router.render(); },
  }, [{ value: '', label: 'All statuses' }, ...JOB_STATUS_OPTIONS].map((o) =>
    el('option', { value: o.value, ...(o.value === jobStatusFilter ? { selected: 'selected' } : {}) }, o.label)));

  root.append(viewHeader('Jobs', '+ New job', () => jobForm(null, properties), filter));
  if (!jobs.length) { root.append(emptyState('No jobs match.')); return; }

  const table = el('table');
  table.append(el('thead', {}, el('tr', {}, [
    th('Date'), th('Customer'), th('Property', 'hide-sm'), th('Service'), th('Status'), th('Tech', 'hide-sm'), th('Price'), th(''),
  ])));
  const tbody = el('tbody');
  for (const j of jobs) {
    const statusSelect = el('select', {
      class: 'badge ' + j.status, style: 'border:none; cursor:pointer;',
      onchange: async (e) => {
        try { await api.patch(`/api/jobs/${j.id}/status`, { status: e.target.value }); toast('Status updated'); router.render(); }
        catch (err) { toast(err.message, true); }
      },
    }, JOB_STATUS_OPTIONS.map((o) => el('option', { value: o.value, ...(o.value === j.status ? { selected: 'selected' } : {}) }, o.label)));

    tbody.append(el('tr', {}, [
      td(fmtDate(j.scheduledDate)),
      td(custName(j.customerId)),
      td(propAddr(j.propertyId), 'hide-sm'),
      td(badge(j.serviceType)),
      td(statusSelect),
      td(j.assignedTech || '—', 'hide-sm'),
      td(fmtMoney(j.price)),
      td(el('div', { class: 'row-actions' }, [
        el('button', { class: 'btn small secondary', onclick: () => jobForm(j, properties) }, 'Edit'),
        el('button', { class: 'btn small danger', onclick: () => confirmDelete('Delete this job?', () => api.del(`/api/jobs/${j.id}`)) }, 'Delete'),
      ])),
    ]));
  }
  table.append(tbody);
  root.append(el('div', { class: 'panel' }, table));
}

function jobForm(existing, properties) {
  if (!properties.length) { toast('Add a property first', true); return; }
  const values = existing ? { ...existing } : {};
  if (values.scheduledDate) values.scheduledDate = values.scheduledDate.slice(0, 10);
  modal.open(
    existing ? 'Edit job' : 'New job',
    [
      { name: 'propertyId', label: 'Property', type: 'select', required: true,
        options: properties.map((p) => ({ value: p.id, label: p.address })) },
      { name: 'scheduledDate', label: 'Scheduled date', type: 'date', required: true },
      { name: 'serviceType', label: 'Service type', type: 'select', default: 'pool', options: SERVICE_OPTIONS },
      { name: 'status', label: 'Status', type: 'select', default: 'scheduled', options: JOB_STATUS_OPTIONS },
      { name: 'recurrence', label: 'Recurrence', type: 'select', default: 'none', options: RECURRENCE_OPTIONS },
      { name: 'assignedTech', label: 'Assigned tech' },
      { name: 'price', label: 'Price ($)', type: 'number', step: '0.01' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    async (data) => {
      if (existing) await api.put(`/api/jobs/${existing.id}`, data);
      else await api.post('/api/jobs', data);
      toast('Job saved');
      router.render();
    },
    values
  );
}

// ---------- Invoices ----------
async function renderInvoices(root) {
  const [invoices, customers, jobs] = await Promise.all([
    api.get('/api/invoices'),
    api.get('/api/customers'),
    api.get('/api/jobs'),
  ]);
  const custName = (cid) => (customers.find((c) => c.id === cid) || {}).name || '(unknown)';

  root.append(viewHeader('Invoices', '+ New invoice', () => invoiceForm(null, customers, jobs)));
  if (!invoices.length) { root.append(emptyState('No invoices yet.')); return; }

  const table = el('table');
  table.append(el('thead', {}, el('tr', {}, [
    th('Customer'), th('Issued', 'hide-sm'), th('Due'), th('Amount'), th('Status'), th(''),
  ])));
  const tbody = el('tbody');
  for (const i of invoices) {
    const statusSelect = el('select', {
      class: 'badge ' + i.status, style: 'border:none; cursor:pointer;',
      onchange: async (e) => {
        try { await api.patch(`/api/invoices/${i.id}/status`, { status: e.target.value }); toast('Status updated'); router.render(); }
        catch (err) { toast(err.message, true); }
      },
    }, INVOICE_STATUS_OPTIONS.map((o) => el('option', { value: o.value, ...(o.value === i.status ? { selected: 'selected' } : {}) }, o.label)));

    tbody.append(el('tr', {}, [
      td(custName(i.customerId)),
      td(fmtDate(i.issuedDate), 'hide-sm'),
      td(fmtDate(i.dueDate)),
      td(fmtMoney(i.amount)),
      td(statusSelect),
      td(el('div', { class: 'row-actions' }, [
        el('button', { class: 'btn small danger', onclick: () => confirmDelete('Delete this invoice?', () => api.del(`/api/invoices/${i.id}`)) }, 'Delete'),
      ])),
    ]));
  }
  table.append(tbody);
  root.append(el('div', { class: 'panel' }, table));
}

function invoiceForm(existing, customers, jobs) {
  if (!customers.length) { toast('Add a customer first', true); return; }
  modal.open(
    'New invoice',
    [
      { name: 'customerId', label: 'Customer', type: 'select', required: true,
        options: customers.map((c) => ({ value: c.id, label: c.name })) },
      { name: 'amount', label: 'Amount ($)', type: 'number', step: '0.01', placeholder: 'Leave blank to sum linked jobs' },
      { name: 'status', label: 'Status', type: 'select', default: 'draft', options: INVOICE_STATUS_OPTIONS },
      { name: 'dueDate', label: 'Due date', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    async (data) => {
      const payload = { ...data };
      if (data.amount === '' || data.amount == null) delete payload.amount;
      await api.post('/api/invoices', payload);
      toast('Invoice saved');
      router.render();
    },
    {}
  );
}

// ---------- Router ----------
const views = {
  dashboard: renderDashboard,
  customers: renderCustomers,
  properties: renderProperties,
  jobs: renderJobs,
  invoices: renderInvoices,
};

const router = {
  current: 'dashboard',
  go(view) {
    this.current = view;
    for (const btn of document.querySelectorAll('#tabs button')) {
      btn.classList.toggle('active', btn.dataset.view === view);
    }
    this.render();
  },
  async render() {
    const root = document.getElementById('app');
    root.innerHTML = '<p class="loading">Loading…</p>';
    try {
      const fn = views[this.current] || views.dashboard;
      root.innerHTML = '';
      await fn(root);
    } catch (err) {
      root.innerHTML = '';
      root.append(el('div', { class: 'panel' }, el('div', { class: 'empty' }, `Error: ${err.message}`)));
      toast(err.message, true);
    }
  },
};

let _debounce;
function debouncedReload() {
  clearTimeout(_debounce);
  _debounce = setTimeout(() => router.render(), 250);
}

document.getElementById('tabs').addEventListener('click', (e) => {
  if (e.target.dataset.view) router.go(e.target.dataset.view);
});

router.render();
