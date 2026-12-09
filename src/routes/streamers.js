const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../auth');
const {
  parsePagination,
  publicDonation,
  findStreamerByUsername,
  paidTotals,
  topDonors,
} = require('../helpers');

const router = express.Router();

function publicProfile(streamer) {
  const totals = paidTotals(db, streamer.id);
  return {
    username: streamer.username,
    display_name: streamer.display_name,
    goal_amount: streamer.goal_amount,
    min_alert_amount: streamer.min_alert_amount,
    alert_sound: streamer.alert_sound,
    total_donated: totals.total,
    donation_count: totals.count,
    goal_progress:
      streamer.goal_amount > 0
        ? Math.min(100, Math.round((totals.total / streamer.goal_amount) * 100))
        : 0,
    created_at: streamer.created_at,
  };
}

// GET /api/streamers/me/donations — semua donasi milik streamer (auth, termasuk pending)
// (Ditaruh sebelum /:username supaya "me" tidak kebaca sebagai username.)
router.get('/me/donations', authMiddleware, (req, res) => {
  const { limit, offset } = parsePagination(req);
  const rows = db
    .prepare(
      'SELECT * FROM donations WHERE streamer_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?'
    )
    .all(req.streamer.id, limit, offset);
  const total = db
    .prepare('SELECT COUNT(*) AS count FROM donations WHERE streamer_id = ?')
    .get(req.streamer.id).count;
  return res.json({ total, limit, offset, donations: rows.map(publicDonation) });
});

// PUT /api/streamers/me — update profil & pengaturan alert (auth)
router.put('/me', authMiddleware, (req, res) => {
  const { display_name, goal_amount, min_alert_amount, alert_sound } = req.body || {};
  const updates = [];

  if (display_name !== undefined) {
    if (typeof display_name !== 'string' || display_name.trim().length < 1 || display_name.length > 50) {
      return res.status(400).json({ error: 'display_name wajib diisi (maks 50 karakter)' });
    }
    updates.push(['display_name = ?', display_name.trim()]);
  }
  if (goal_amount !== undefined) {
    if (!Number.isInteger(goal_amount) || goal_amount < 0) {
      return res.status(400).json({ error: 'goal_amount harus bilangan bulat >= 0' });
    }
    updates.push(['goal_amount = ?', goal_amount]);
  }
  if (min_alert_amount !== undefined) {
    if (!Number.isInteger(min_alert_amount) || min_alert_amount < 0) {
      return res.status(400).json({ error: 'min_alert_amount harus bilangan bulat >= 0' });
    }
    updates.push(['min_alert_amount = ?', min_alert_amount]);
  }
  if (alert_sound !== undefined) {
    if (typeof alert_sound !== 'string' || alert_sound.length > 50) {
      return res.status(400).json({ error: 'alert_sound maksimal 50 karakter' });
    }
    updates.push(['alert_sound = ?', alert_sound]);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'tidak ada field yang diupdate' });
  }

  const setClause = updates.map(([clause]) => clause).join(', ');
  const values = updates.map(([, value]) => value);
  db.prepare(`UPDATE streamers SET ${setClause} WHERE id = ?`).run(...values, req.streamer.id);

  const streamer = db.prepare('SELECT * FROM streamers WHERE id = ?').get(req.streamer.id);
  return res.json(publicProfile(streamer));
});

// GET /api/streamers/:username — profil publik
router.get('/:username', (req, res) => {
  const streamer = findStreamerByUsername(db, req.params.username);
  if (!streamer) {
    return res.status(404).json({ error: 'streamer tidak ditemukan' });
  }
  return res.json(publicProfile(streamer));
});

// GET /api/streamers/:username/donations — donasi publik (hanya yang paid)
router.get('/:username/donations', (req, res) => {
  const streamer = findStreamerByUsername(db, req.params.username);
  if (!streamer) {
    return res.status(404).json({ error: 'streamer tidak ditemukan' });
  }
  const { limit, offset } = parsePagination(req);
  const rows = db
    .prepare(
      "SELECT * FROM donations WHERE streamer_id = ? AND status = 'paid' ORDER BY paid_at DESC, id DESC LIMIT ? OFFSET ?"
    )
    .all(streamer.id, limit, offset);
  const total = db
    .prepare("SELECT COUNT(*) AS count FROM donations WHERE streamer_id = ? AND status = 'paid'")
    .get(streamer.id).count;
  return res.json({ total, limit, offset, donations: rows.map(publicDonation) });
});

// GET /api/streamers/:username/stats — statistik donasi
router.get('/:username/stats', (req, res) => {
  const streamer = findStreamerByUsername(db, req.params.username);
  if (!streamer) {
    return res.status(404).json({ error: 'streamer tidak ditemukan' });
  }
  const totals = paidTotals(db, streamer.id);
  return res.json({
    username: streamer.username,
    display_name: streamer.display_name,
    goal_amount: streamer.goal_amount,
    total_amount: totals.total,
    donation_count: totals.count,
    goal_progress:
      streamer.goal_amount > 0
        ? Math.min(100, Math.round((totals.total / streamer.goal_amount) * 100))
        : 0,
    top_donors: topDonors(db, streamer.id, 5),
  });
});

module.exports = router;
