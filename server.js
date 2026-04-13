// ============================================
// AYUFRESH — Full Stack Server (sql.js)
// ============================================
require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'ayufresh.db');

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

let db;

async function initDB() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }
  db.run(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
    address TEXT NOT NULL, city TEXT NOT NULL, state TEXT DEFAULT 'Maharashtra',
    pin TEXT NOT NULL, quantity INTEGER DEFAULT 1, total REAL NOT NULL,
    payment TEXT NOT NULL, status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    email TEXT NOT NULL, phone TEXT, subject TEXT,
    message TEXT NOT NULL, read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  saveDB();
  console.log('✅ Database ready');
}

function saveDB() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  return queryAll(sql, params)[0] || null;
}

function runSql(sql, params = []) {
  db.run(sql, params);
  saveDB();
}

// ── Email ──
let transporter = null;
if (process.env.EMAIL_USER && process.env.EMAIL_PASS && process.env.EMAIL_USER !== 'your-email@gmail.com') {
  transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: false,
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  transporter.verify((err) => {
    if (err) console.log('⚠️  Email not configured:', err.message);
    else console.log('✅ Email notifications active');
  });
} else {
  console.log('⚠️  Email not configured — orders saved to database only');
}

function generateOrderId() {
  const d = new Date();
  return `AYU-${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}-${Math.floor(Math.random()*9000)+1000}`;
}

async function sendOrderEmail(order) {
  if (!transporter) return;
  const to = process.env.EMAIL_TO || process.env.EMAIL_USER;
  try {
    await transporter.sendMail({
      from: `"Ayufresh Orders" <${process.env.EMAIL_USER}>`, to,
      subject: `🌿 New Order ${order.order_id} — ₹${order.total} from ${order.name}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#faf8f5;border-radius:12px;overflow:hidden;">
        <div style="background:#3d2c1e;padding:24px 30px;"><h1 style="color:#e5d6c4;margin:0;font-size:22px;">🌿 New Ayufresh Order!</h1></div>
        <div style="padding:30px;">
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:8px 0;font-weight:bold;color:#3d2c1e;width:140px;">Order ID</td><td style="color:#6b5744;">${order.order_id}</td></tr>
            <tr><td style="padding:8px 0;font-weight:bold;color:#3d2c1e;">Customer</td><td>${order.name}</td></tr>
            <tr><td style="padding:8px 0;font-weight:bold;color:#3d2c1e;">Phone</td><td>${order.phone}</td></tr>
            <tr><td style="padding:8px 0;font-weight:bold;color:#3d2c1e;">Email</td><td>${order.email}</td></tr>
            <tr><td style="padding:8px 0;font-weight:bold;color:#3d2c1e;">Address</td><td>${order.address}, ${order.city}, ${order.state} - ${order.pin}</td></tr>
            <tr><td style="padding:8px 0;font-weight:bold;color:#3d2c1e;">Qty</td><td>${order.quantity} bottle(s)</td></tr>
            <tr><td style="padding:8px 0;font-weight:bold;color:#3d2c1e;">Payment</td><td>${order.payment.toUpperCase()}</td></tr>
          </table>
          <div style="margin-top:20px;padding:16px;background:#e5d6c4;border-radius:8px;text-align:center;">
            <span style="font-size:28px;font-weight:bold;color:#3d2c1e;">₹${order.total}</span>
          </div>
        </div>
      </div>`
    });
    console.log(`📧 Email sent for ${order.order_id}`);
  } catch (err) { console.error('Email error:', err.message); }
}

async function sendContactEmail(c) {
  if (!transporter) return;
  try {
    await transporter.sendMail({
      from: `"Ayufresh" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_TO || process.env.EMAIL_USER,
      subject: `📩 Contact: ${c.subject} from ${c.name}`,
      html: `<div style="font-family:Arial;max-width:600px;margin:0 auto;padding:30px;background:#faf8f5;border-radius:12px;">
        <h2 style="color:#3d2c1e;">New Contact</h2>
        <p><b>Name:</b> ${c.name}</p><p><b>Email:</b> ${c.email}</p>
        <p><b>Phone:</b> ${c.phone||'N/A'}</p><p><b>Subject:</b> ${c.subject}</p>
        <div style="background:#fff;padding:20px;border-radius:8px;border-left:4px solid #e5d6c4;margin-top:16px;">${c.message}</div>
      </div>`
    });
  } catch (err) { console.error('Contact email error:', err.message); }
}

// ══════ PAGES ══════
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'views', 'index.html')));
app.get('/about', (req, res) => res.sendFile(path.join(__dirname, 'views', 'about.html')));
app.get('/contact', (req, res) => res.sendFile(path.join(__dirname, 'views', 'contact.html')));
app.get('/order', (req, res) => res.sendFile(path.join(__dirname, 'views', 'order.html')));
app.get('/order-success', (req, res) => res.sendFile(path.join(__dirname, 'views', 'order-success.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'views', 'admin.html')));

// ══════ API — Orders ══════
app.post('/api/orders', async (req, res) => {
  try {
    const { name, phone, email, address, city, state, pin, quantity, payment } = req.body;
    if (!name || !phone || !email || !address || !city || !pin || !payment)
      return res.status(400).json({ error: 'All required fields must be filled' });
    const order_id = generateOrderId();
    const qty = parseInt(quantity) || 1;
    const total = qty * 249;
    runSql(
      `INSERT INTO orders (order_id,name,phone,email,address,city,state,pin,quantity,total,payment) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [order_id, name, phone, email, address, city, state||'Maharashtra', pin, qty, total, payment]
    );
    const order = { order_id, name, phone, email, address, city, state: state||'Maharashtra', pin, quantity:qty, total, payment };
    sendOrderEmail(order);
    res.json({ success: true, order_id, total });
  } catch (err) { console.error('Order error:', err); res.status(500).json({ error: 'Failed to place order' }); }
});

// ══════ API — Contacts ══════
app.post('/api/contacts', async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    if (!name || !email || !message) return res.status(400).json({ error: 'Name, email and message required' });
    runSql('INSERT INTO contacts (name,email,phone,subject,message) VALUES (?,?,?,?,?)',
      [name, email, phone||'', subject||'General', message]);
    sendContactEmail({ name, email, phone, subject, message });
    res.json({ success: true });
  } catch (err) { console.error('Contact error:', err); res.status(500).json({ error: 'Failed' }); }
});

// ══════ API — Admin ══════
app.post('/api/admin/login', (req, res) => {
  if (req.body.password === (process.env.ADMIN_PASSWORD || 'ayufresh2026'))
    res.json({ success: true, token: 'admin-' + Date.now() });
  else res.status(401).json({ error: 'Invalid password' });
});

app.get('/api/admin/orders', (req, res) => res.json(queryAll('SELECT * FROM orders ORDER BY created_at DESC')));

app.patch('/api/admin/orders/:id', (req, res) => {
  runSql('UPDATE orders SET status=? WHERE id=?', [req.body.status, parseInt(req.params.id)]);
  res.json({ success: true });
});

app.delete('/api/admin/orders/:id', (req, res) => {
  runSql('DELETE FROM orders WHERE id=?', [parseInt(req.params.id)]);
  res.json({ success: true });
});

app.get('/api/admin/contacts', (req, res) => res.json(queryAll('SELECT * FROM contacts ORDER BY created_at DESC')));

app.patch('/api/admin/contacts/:id/read', (req, res) => {
  runSql('UPDATE contacts SET read=1 WHERE id=?', [parseInt(req.params.id)]);
  res.json({ success: true });
});

app.get('/api/admin/stats', (req, res) => {
  res.json({
    totalOrders: queryOne('SELECT COUNT(*) as c FROM orders').c,
    totalRevenue: queryOne('SELECT COALESCE(SUM(total),0) as s FROM orders').s,
    pendingOrders: queryOne("SELECT COUNT(*) as c FROM orders WHERE status='pending'").c,
    unreadContacts: queryOne('SELECT COUNT(*) as c FROM contacts WHERE read=0').c,
  });
});

// ── Start ──
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🌿 Ayufresh running at http://localhost:${PORT}`);
    console.log(`📋 Admin: http://localhost:${PORT}/admin`);
    console.log(`🔑 Password: ayufresh2026\n`);
  });
});
