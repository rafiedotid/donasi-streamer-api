const express = require('express');
const db = require('./src/db');

const authRoutes = require('./src/routes/auth');
const streamerRoutes = require('./src/routes/streamers');
const donationRoutes = require('./src/routes/donations');
const webhookRoutes = require('./src/routes/webhooks');
const overlayRoutes = require('./src/routes/overlay');

const app = express();
app.use(express.json({ limit: '100kb' }));

// Rate limit sederhana di memori untuk endpoint publik yang rawan spam.
const buckets = new Map(); // ip -> { count, resetAt }
function rateLimit(maxPerMinute) {
  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || 'unknown';
    let bucket = buckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + 60 * 1000 };
      buckets.set(ip, bucket);
    }
    bucket.count += 1;
    if (bucket.count > maxPerMinute) {
      return res.status(429).json({ error: 'terlalu banyak request, coba lagi sebentar' });
    }
    next();
  };
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'donasi-streamer-api' });
});

app.use('/api/auth', rateLimit(60), authRoutes);
app.use('/api/streamers', streamerRoutes);
app.use('/api', rateLimit(60), donationRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/overlay', overlayRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'tidak ditemukan' });
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'body JSON tidak valid' });
  }
  console.error(err);
  res.status(500).json({ error: 'kesalahan server' });
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
  console.log(`donasi-streamer-api jalan di http://localhost:${PORT}`);
});

process.on('SIGINT', () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
});

module.exports = app;
