// Hub SSE sederhana: streamer -> kumpulan response yang sedang subscribe.
const clients = new Map(); // username -> Set<res>

function subscribe(username, res) {
  if (!clients.has(username)) clients.set(username, new Set());
  clients.get(username).add(res);
}

function unsubscribe(username, res) {
  const set = clients.get(username);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clients.delete(username);
}

function broadcast(username, donation) {
  const set = clients.get(username);
  if (!set || set.size === 0) return;
  const payload = `event: donation\ndata: ${JSON.stringify(donation)}\n\n`;
  for (const res of set) {
    try {
      res.write(payload);
    } catch {
      // klien sudah putus, akan dibersihkan saat 'close'
    }
  }
}

module.exports = { subscribe, unsubscribe, broadcast };
