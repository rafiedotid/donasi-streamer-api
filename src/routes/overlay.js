const express = require('express');
const db = require('../db');
const { findStreamerByUsername, publicDonation, paidTotals, topDonors } = require('../helpers');
const { subscribe, unsubscribe } = require('../sse');

const router = express.Router();

// GET /api/overlay/:username/latest — polling untuk OBS browser source:
// donasi paid terbaru + progres goal. Cocok dipoll tiap beberapa detik.
router.get('/:username/latest', (req, res) => {
  const streamer = findStreamerByUsername(db, req.params.username);
  if (!streamer) {
    return res.status(404).json({ error: 'streamer tidak ditemukan' });
  }
  const totals = paidTotals(db, streamer.id);
  const latest = db
    .prepare(
      "SELECT * FROM donations WHERE streamer_id = ? AND status = 'paid' ORDER BY paid_at DESC, id DESC LIMIT 1"
    )
    .get(streamer.id);

  return res.json({
    username: streamer.username,
    display_name: streamer.display_name,
    goal_amount: streamer.goal_amount,
    min_alert_amount: streamer.min_alert_amount,
    alert_sound: streamer.alert_sound,
    total_amount: totals.total,
    donation_count: totals.count,
    goal_progress:
      streamer.goal_amount > 0
        ? Math.min(100, Math.round((totals.total / streamer.goal_amount) * 100))
        : 0,
    top_donors: topDonors(db, streamer.id, 3),
    latest_donation: latest ? publicDonation(latest) : null,
  });
});

// GET /api/overlay/:username/stream — SSE alert live: setiap donasi paid
// langsung dikirim sebagai event "donation" ke semua klien yang subscribe.
router.get('/:username/stream', (req, res) => {
  const streamer = findStreamerByUsername(db, req.params.username);
  if (!streamer) {
    return res.status(404).json({ error: 'streamer tidak ditemukan' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write('event: connected\n');
  res.write(`data: ${JSON.stringify({ username: streamer.username })}\n\n`);

  subscribe(streamer.username, res);
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      // klien sudah putus
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe(streamer.username, res);
  });
});

module.exports = router;
