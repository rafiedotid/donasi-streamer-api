const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

function signToken(streamer) {
  return jwt.sign(
    { id: streamer.id, username: streamer.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer (.+)$/);
  if (!match) {
    return res.status(401).json({ error: 'token tidak ditemukan' });
  }
  try {
    req.streamer = jwt.verify(match[1], JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'token tidak valid' });
  }
}

module.exports = { signToken, authMiddleware, JWT_SECRET };
