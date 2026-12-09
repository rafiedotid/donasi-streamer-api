const express = require('express');
const db = require('../db');
const { publicDonation } = require('../helpers');
const { broadcast } = require('../sse');

const router = express.Router();

// POST /api/webhooks/payment — callback dari payment gateway.
// Body: { donation_id, amount, status }
// Hanya status "paid" dengan amount yang cocok yang menandai donasi lunas.
router.post('/payment', (req, res) => {
  const { donation_id, amount, status } = req.body || {};

  if (!Number.isInteger(donation_id)) {
    return res.status(400).json({ error: 'donation_id wajib diisi (bilangan bulat)' });
  }
  if (!Number.isInteger(amount) || amount < 0) {
    return res.status(400).json({ error: 'amount harus bilangan bulat >= 0' });
  }
  if (status !== 'paid') {
    return res.status(400).json({ error: 'status harus "paid"' });
  }

  const donation = db.prepare('SELECT * FROM donations WHERE id = ?').get(donation_id);
  if (!donation) {
    return res.status(404).json({ error: 'donasi tidak ditemukan' });
  }
  if (donation.amount !== amount) {
    return res.status(400).json({ error: 'jumlah tidak cocok dengan donasi' });
  }
  if (donation.status === 'paid') {
    // Idempotent: webhook yang sama dikirim dua kali tidak menggandakan.
    return res.json(publicDonation(donation));
  }

  const paidAt = new Date().toISOString();
  db.prepare("UPDATE donations SET status = 'paid', paid_at = ? WHERE id = ?").run(paidAt, donation.id);
  const updated = db.prepare('SELECT * FROM donations WHERE id = ?').get(donation.id);
  const streamer = db.prepare('SELECT username FROM streamers WHERE id = ?').get(updated.streamer_id);
  broadcast(streamer.username, publicDonation(updated));

  return res.json(publicDonation(updated));
});

module.exports = router;
