// Helper validasi & util kecil yang dipakai di beberapa route.
function isValidUsername(username) {
  return typeof username === 'string' && /^[a-z0-9_]{3,30}$/.test(username);
}

function parsePagination(req) {
  let limit = parseInt(req.query.limit, 10);
  let offset = parseInt(req.query.offset, 10);
  if (!Number.isFinite(limit) || limit < 1) limit = 20;
  if (limit > 100) limit = 100;
  if (!Number.isFinite(offset) || offset < 0) offset = 0;
  return { limit, offset };
}

function publicDonation(row) {
  return {
    id: row.id,
    donor_name: row.donor_name,
    amount: row.amount,
    message: row.message,
    status: row.status,
    created_at: row.created_at,
    paid_at: row.paid_at,
  };
}

function findStreamerByUsername(db, username) {
  return db.prepare('SELECT * FROM streamers WHERE username = ?').get(username);
}

function paidTotals(db, streamerId) {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM donations WHERE streamer_id = ? AND status = 'paid'"
    )
    .get(streamerId);
  return { count: row.count, total: row.total };
}

function topDonors(db, streamerId, limit = 5) {
  return db
    .prepare(
      `SELECT donor_name, SUM(amount) AS total, COUNT(*) AS count
       FROM donations
       WHERE streamer_id = ? AND status = 'paid'
       GROUP BY donor_name
       ORDER BY total DESC
       LIMIT ?`
    )
    .all(streamerId, limit);
}

module.exports = {
  isValidUsername,
  parsePagination,
  publicDonation,
  findStreamerByUsername,
  paidTotals,
  topDonors,
};
