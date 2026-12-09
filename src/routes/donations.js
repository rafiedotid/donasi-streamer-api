const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../auth');
const { findStreamerByUsername, publicDonation } = require('../helpers');
const { broadcast } = require('../sse');

const router = express.Router();

function markPaid(donation) {
  if (donation.status === 'paid') return donation;
  const paidAt = new Date().toISOString();
  db.prepare("UPDATE donations SET status = 'paid', paid_at = ? WHERE id = ?").run(paidAt, donation.id);
  const updated = db.prepare('SELECT * FROM donations WHERE id = ?').get(donation.id);
  const streamer = db.prepare('SELECT username FROM streamers WHERE id = ?').get(updated.streamer_id);
  broadcast(streamer.username, publicDonation(updated));
  return updated;
}

// POST /api/donate/:username — donasi publik (tanpa auth), status awal "pending"
router.post('/donate/:username', (req, res) => {
  const streamer = findStreamerByUsername(db, req.params.username);
  if (!streamer) {
    return res.status(404).json({ error: 'streamer tidak ditemukan' });
  }

  const { donor_name, amount, message } = req.body || {};

  if (typeof donor_name !== 'string' || donor_name.trim().length < 1 || donor_name.length > 50) {
    return res.status(400).json({ error: 'donor_name wajib diisi (maks 50 karakter)' });
  }
  if (!Number.isInteger(amount) || amount < 1000) {
    return res.status(400).json({ error: 'amount harus bilangan bulat minimal 1000' });
  }
  if (message !== undefined && (typeof message !== 'string' || message.length > 200)) {
    return res.status(400).json({ error: 'message maksimal 200 karakter' });
  }

  const result = db
    .prepare('INSERT INTO donations (streamer_id, donor_name, amount, message) VALUES (?, ?, ?, ?)')
    .run(streamer.id, donor_name.trim(), amount, (message || '').trim());
  const donation = db.prepare('SELECT * FROM donations WHERE id = ?').get(result.lastInsertRowid);

  return res.status(201).json({
    ...publicDonation(donation),
    streamer: streamer.username,
    note: 'donasi dibuat dengan status pending — akan muncul di alert setelah pembayaran dikonfirmasi lewat webhook atau konfirmasi manual',
  });
});

// POST /api/donations/:id/confirm — konfirmasi manual oleh streamer pemilik (auth)
// Dipakai untuk pembayaran manual atau saat testing; pembayaran asli lewat webhook.
router.post('/donations/:id/confirm', authMiddleware, (req, res) => {
  const donation = db.prepare('SELECT * FROM donations WHERE id = ?').get(req.params.id);
  if (!donation) {
    return res.status(404).json({ error: 'donasi tidak ditemukan' });
  }
  if (donation.streamer_id !== req.streamer.id) {
    return res.status(403).json({ error: 'bukan donasi untuk streamer ini' });
  }

  const updated = markPaid(donation);
  return res.json(publicDonation(updated));
});

module.exports = router;
