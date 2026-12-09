const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken } = require('../auth');
const { isValidUsername } = require('../helpers');

const router = express.Router();

function publicStreamer(row) {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    goal_amount: row.goal_amount,
    min_alert_amount: row.min_alert_amount,
    alert_sound: row.alert_sound,
    created_at: row.created_at,
  };
}

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { username, display_name, password } = req.body || {};

  if (!isValidUsername(username)) {
    return res.status(400).json({
      error: 'username harus 3-30 karakter, huruf kecil, angka, atau underscore',
    });
  }
  if (typeof display_name !== 'string' || display_name.trim().length < 1 || display_name.length > 50) {
    return res.status(400).json({ error: 'display_name wajib diisi (maks 50 karakter)' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'password minimal 6 karakter' });
  }

  const existing = db.prepare('SELECT id FROM streamers WHERE username = ?').get(username);
  if (existing) {
    return res.status(409).json({ error: 'username sudah dipakai' });
  }

  const password_hash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare('INSERT INTO streamers (username, display_name, password_hash) VALUES (?, ?, ?)')
    .run(username, display_name.trim(), password_hash);
  const streamer = db.prepare('SELECT * FROM streamers WHERE id = ?').get(result.lastInsertRowid);

  return res.status(201).json({
    ...publicStreamer(streamer),
    token: signToken(streamer),
  });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'username dan password wajib diisi' });
  }

  const streamer = db.prepare('SELECT * FROM streamers WHERE username = ?').get(username);
  if (!streamer || !bcrypt.compareSync(password, streamer.password_hash)) {
    return res.status(401).json({ error: 'username atau password salah' });
  }

  return res.json({
    ...publicStreamer(streamer),
    token: signToken(streamer),
  });
});

module.exports = router;
