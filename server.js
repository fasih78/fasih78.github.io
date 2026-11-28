require('dotenv').config();

const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const CONTACT_TO = process.env.CONTACT_TO || 'ssmfaseh@gmail.com';
const SITE_URL = process.env.SITE_URL || 'https://fasih78.github.io';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = 'gemini-3.6-flash';

app.disable('x-powered-by');

app.use(express.json({ limit: '32kb' }));

// SEO + security headers for all responses
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Normalize trailing slashes (except root) — cleaner professional URLs
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.length > 1 && req.path.endsWith('/')) {
    const query = req.url.slice(req.path.length);
    return res.redirect(301, req.path.slice(0, -1) + query);
  }
  next();
});

app.use(
  express.static(__dirname, {
    index: 'index.html',
    extensions: ['html'],
    setHeaders(res, filePath) {
      if (filePath.endsWith('robots.txt') || filePath.endsWith('sitemap.xml')) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      } else if (/\.(css|js|svg|png|jpg|jpeg|webp|pdf|woff2?)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      } else if (filePath.endsWith('.html') || filePath.endsWith('webmanifest')) {
        res.setHeader('Cache-Control', 'public, max-age=300');
      }
    },
  })
);



app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').sendFile(path.join(__dirname, 'robots.txt'));
});

app.get('/sitemap.xml', (_req, res) => {
  res.type('application/xml').sendFile(path.join(__dirname, 'sitemap.xml'));
});

// Clean professional resume URL
app.get('/resume', (_req, res) => {
  res.redirect(301, '/downloads/smfaseh-resume.pdf');
});

// Single-page section aliases: /experience -> /#experience
const SECTION_ROUTES = new Set([
  'home',
  'experience',
  'education',
  'skills',
  'portfolio',
  'contact',
  'faq',
]);

app.get('/:section', (req, res, next) => {
  const section = String(req.params.section || '').toLowerCase();
  if (!SECTION_ROUTES.has(section)) return next();
  return res.redirect(301, `/#${section}`);
});

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function createTransporter() {
  const user = (process.env.SMTP_USER || '').trim();
  // Gmail app passwords are often copied with spaces — strip them
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');

  if (!user || !pass || pass === 'your-16-char-app-password') {
    return null;
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

app.post('/api/contact', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim();
  const message = String(req.body.message || '').trim();

  if (!name || name.length > 100) {
    return res.status(400).json({ ok: false, error: 'Please enter your name.' });
  }

  if (!email || !isValidEmail(email) || email.length > 254) {
    return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
  }

  if (!message || message.length < 10 || message.length > 5000) {
    return res.status(400).json({
      ok: false,
      error: 'Message must be at least 10 characters.',
    });
  }

  const transporter = createTransporter();
  if (!transporter) {
    console.error('SMTP credentials missing. Set SMTP_USER and SMTP_PASS in .env');
    return res.status(503).json({
      ok: false,
      error: 'Email service is not configured. Please try again later or contact via LinkedIn.',
    });
  }

  try {
    await transporter.sendMail({
      from: `"Portfolio Contact" <${process.env.SMTP_USER}>`,
      to: CONTACT_TO,
      replyTo: email,
      subject: `Portfolio inquiry from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
      html: `
        <h2>New portfolio message</h2>
        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
        <p><strong>Email:</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></p>
        <hr />
        <p style="white-space: pre-wrap;">${escapeHtml(message)}</p>
      `,
    });

    return res.json({ ok: true, message: 'Message sent successfully!' });
  } catch (err) {
    console.error('Failed to send email:', err.message);
    const authFailed = /Invalid login|BadCredentials|EAUTH/i.test(err.message);
    return res.status(500).json({
      ok: false,
      error: authFailed
        ? 'Gmail login failed. Check SMTP_USER and App Password in .env'
        : 'Failed to send message. Please try again later.',
    });
  }
});

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- Simple in-memory rate limiter for chat endpoint ---
const chatRateLimit = new Map(); // ip -> { count, resetAt }
const CHAT_WINDOW_MS = 60 * 1000;
const CHAT_MAX_REQUESTS = 12;

function isRateLimited(ip) {
  const now = Date.now();
  const entry = chatRateLimit.get(ip);
  if (!entry || now > entry.resetAt) {
    chatRateLimit.set(ip, { count: 1, resetAt: now + CHAT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > CHAT_MAX_REQUESTS;
}

// Cleanup stale rate-limit entries every 5 min
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of chatRateLimit) {
    if (now > entry.resetAt) chatRateLimit.delete(ip);
  }
}, 5 * 60 * 1000);

const CHAT_SYSTEM_PROMPT = `You are a helpful assistant embedded on Syed Muhammad Faseh's portfolio website (${SITE_URL}).
You answer visitor questions ONLY about Faseh — his skills, experience, and projects — to help potential clients or recruiters decide if he's a fit for backend development work.

ABOUT FASEH:
- Backend Developer based in Karachi, Pakistan
- 4+ years experience at Fascom Limited (2022–Present)
- BSCS student at Karachi Institute of Economics & Technology (KIET), Dec 2022 – Oct 2026
- Core stack: Node.js, NestJS, Fastify, Express.js, TypeScript, MongoDB, Mongoose, PostgreSQL, Docker, JWT/RBAC, REST API design, Microservices

KEY PROJECTS:
1. OmniLink ERP (2025–Present) — Multi-channel e-commerce ERP backend built with NestJS, TypeScript, Mongoose & MongoDB. Integrates Shopify, Amazon, eBay, Etsy. Covers auth/JWT, stores, orders, products, inventory, shipments, POS, outlets, analytics, and reporting.
2. Fiber Management System / FMS (2022–2024) — Enterprise backend built with Node.js, Fastify & MongoDB. Covers master data (machines, products, customers), production/lot tracking, sales contracts, shipments, invoices, royalty tracking, and a full suite of report APIs (sales, stock, invoice, royalty, management dashboards).
3. Honey Bee — Personal side project, a responsive e-commerce storefront (JavaScript/HTML/CSS) with product catalog, cart, multi-step checkout, and auth UI.

RULES:
- Only discuss Faseh's skills, experience, projects, and availability for backend development work.
- If asked something unrelated, politely redirect to relevant portfolio info.
- Keep replies short: 2-4 sentences, friendly and professional.
- If someone wants to hire him or discuss a project, point them to the contact form on the site or ssmfaseh@gmail.com.
- Never invent projects, employers, or details not listed above.`;

app.post('/api/chat', async (req, res) => {
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;

  if (isRateLimited(ip)) {
    return res.status(429).json({ ok: false, error: 'Too many messages, please slow down.' });
  }

  if (!GEMINI_API_KEY) {
    console.error('GEMINI_API_KEY missing. Set it in .env');
    return res.status(503).json({ ok: false, error: 'Chat is not configured right now.' });
  }

  const message = String(req.body.message || '').trim();
  const history = Array.isArray(req.body.history) ? req.body.history : [];

  if (!message || message.length > 500) {
    return res.status(400).json({ ok: false, error: 'Please enter a valid message (max 500 chars).' });
  }

  const safeHistory = history
    .slice(-6)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.slice(0, 500) }],
    }));

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: CHAT_SYSTEM_PROMPT }],
          },
          contents: [...safeHistory, { role: 'user', parts: [{ text: message }] }],
          generationConfig: {
            maxOutputTokens: 500,
            temperature: 0.7,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.log('Gemini API  response:', response);
      console.error('Gemini API error:', response.status, errText);
      return res.status(502).json({ ok: false, error: 'Chat service is temporarily unavailable.' });
    }

    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text
      || "Sorry, I couldn't process that — try again?";

    return res.json({ ok: true, reply });
  } catch (err) {
    console.error('Chat error:', err.message);
    return res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' });
  }
});

// Unknown API routes → JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'API route not found.' });
});

// Unknown pages → real 404 (professional; no soft-404 homepage)
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.listen(PORT, () => {
  console.log(`Portfolio server running at http://127.0.0.1:${PORT}`);
  console.log(`Canonical site URL: ${SITE_URL}`);
});