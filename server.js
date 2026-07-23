require('dotenv').config();

const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const CONTACT_TO = process.env.CONTACT_TO || 'ssmfaseh@gmail.com';
const SITE_URL = process.env.SITE_URL || 'https://syedmuhammadfaseh.dev';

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
