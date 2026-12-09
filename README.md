# Donasi Streamer API

Backend donasi untuk streamer dengan alert live — daftar sebagai streamer, terima
donasi dari penonton, dan tampilkan alert donasi di OBS saat live.

Dibuat dengan Node.js + Express + SQLite. Tanpa layanan eksternal, tanpa API key.

## Fitur

- Akun streamer (register/login JWT, password di-hash dengan bcrypt)
- Profil publik streamer: nama tampil, target donasi (goal), total donasi, progres goal
- Donasi publik tanpa login, status awal `pending`
- Konfirmasi pembayaran lewat webhook payment gateway (`POST /api/webhooks/payment`)
- Konfirmasi manual oleh streamer (untuk pembayaran manual / testing)
- Daftar donasi, statistik, dan top donatur
- Overlay untuk OBS:
  - `GET /api/overlay/:username/latest` — polling donasi terbaru + progres goal
  - `GET /api/overlay/:username/stream` — SSE, alert donasi masuk secara live

## Cara jalan

```bash
npm install
npm start
```

Server jalan di `http://localhost:3000` (ubah lewat env `PORT`).

Konfigurasi (opsional, salin `.env.example` ke `.env`):

```
PORT=3000
JWT_SECRET=ganti-dengan-secret-acak-yang-panjang
DB_PATH=./data.db
```

Butuh Node.js 22+ (memakai SQLite bawaan Node, `node:sqlite`).

## API

Semua response JSON. Error selalu berbentuk `{ "error": "pesan" }`.

### Auth

| Method | Endpoint | Keterangan |
| ------ | -------- | ---------- |
| POST | `/api/auth/register` | Daftar streamer |
| POST | `/api/auth/login` | Login, balikin token JWT |

```bash
# Daftar
curl -X POST http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"adochan","display_name":"Ado Chan","password":"rahasia123"}'

# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"adochan","password":"rahasia123"}'
```

### Streamer

| Method | Endpoint | Keterangan |
| ------ | -------- | ---------- |
| GET | `/api/streamers/:username` | Profil publik + total donasi |
| PUT | `/api/streamers/me` | Update profil & pengaturan alert (auth) |
| GET | `/api/streamers/me/donations` | Semua donasi milik sendiri, termasuk pending (auth) |
| GET | `/api/streamers/:username/donations` | Donasi publik (hanya yang paid) |
| GET | `/api/streamers/:username/stats` | Total, jumlah donasi, top donatur, progres goal |

```bash
TOKEN="token-jwt-dari-login"

# Atur target donasi & minimal alert
curl -X PUT http://localhost:3000/api/streamers/me \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"goal_amount":500000,"min_alert_amount":10000,"alert_sound":"default"}'
```

### Donasi

| Method | Endpoint | Keterangan |
| ------ | -------- | ---------- |
| POST | `/api/donate/:username` | Kirim donasi (publik, tanpa auth) |
| POST | `/api/donations/:id/confirm` | Konfirmasi manual oleh streamer (auth) |

```bash
# Donasi (status awal: pending)
curl -X POST http://localhost:3000/api/donate/adochan \
  -H 'Content-Type: application/json' \
  -d '{"donor_name":"Budi","amount":25000,"message":"Semangat streamnya!"}'

# Konfirmasi manual (auth, pemilik donasi)
curl -X POST http://localhost:3000/api/donations/1/confirm \
  -H "Authorization: Bearer $TOKEN"
```

### Webhook pembayaran

| Method | Endpoint | Keterangan |
| ------ | -------- | ---------- |
| POST | `/api/webhooks/payment` | Callback dari payment gateway |

```bash
curl -X POST http://localhost:3000/api/webhooks/payment \
  -H 'Content-Type: application/json' \
  -d '{"donation_id":1,"amount":25000,"status":"paid"}'
```

Webhook menandai donasi `paid` hanya kalau `amount` cocok dengan donasi.
Webhook yang sama dikirim dua kali tidak menggandakan (idempotent).

### Overlay (OBS)

| Method | Endpoint | Keterangan |
| ------ | -------- | ---------- |
| GET | `/api/overlay/:username/latest` | Donasi paid terbaru + progres goal |
| GET | `/api/overlay/:username/stream` | SSE alert live |

```bash
# Polling (buat browser source OBS yang refresh berkala)
curl http://localhost:3000/api/overlay/adochan/latest

# Stream live (event "donation" tiap ada donasi paid)
curl --max-time 10 -N http://localhost:3000/api/overlay/adochan/stream
```

## Pembayaran asli (QRIS / payment gateway)

Repo ini **tidak** menyertakan kunci atau integrasi payment gateway apa pun.
Alurnya: penonton donasi → donasi tercatat `pending` → payment gateway
menerima pembayaran → gateway memanggil `POST /api/webhooks/payment` dengan
`donation_id`, `amount`, dan `status: "paid"` → donasi jadi `paid` dan alert
live terkirim ke overlay.

Jadi, untuk menerima QRIS atau e-wallet sungguhan, hubungkan payment gateway
pilihanmu (misalnya Duitku, Tripay, Midtrans, atau QRIS statis + pengecekan
mutasi) ke endpoint webhook di atas. Endpoint
`POST /api/donations/:id/confirm` hanya untuk pembayaran manual atau testing.

## Lisensi

MIT — lihat [LICENSE](LICENSE).
