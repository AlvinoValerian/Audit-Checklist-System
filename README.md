# Audit Pro — Sistem Audit Checklist

Aplikasi audit checklist untuk toko/cabang. Frontend **Next.js 16** (React 19), backend **Express 5**, database **PostgreSQL** lewat **Prisma 7**.

## Struktur Project

```
.
├── frontend/            # Next.js app (dev port 3000)
│   ├── Dockerfile
│   └── src/
├── backend/             # Express API (port 5000)
│   ├── Dockerfile
│   ├── index.js
│   └── prisma/schema.prisma
├── docker-compose.yml   # db + backend + frontend
└── README.md
```

## Kebutuhan

- Node.js 22
- PostgreSQL 16 (lokal atau Docker)
- Docker + Docker Compose (untuk mode Docker)
- API key Carto (opsional, untuk basemap peta)

## Variabel Environment

### `.env` (root, untuk docker compose)

Salin dari `.env.example` di root. File ini hanya dibaca `docker compose` dan tidak masuk image.

| Variabel | Keterangan |
| --- | --- |
| `NEXT_PUBLIC_CARTO_API_KEY` | API key basemap. Dipakai saat **build** frontend |
| `NEXT_PUBLIC_API_URL` | Biarkan kosong agar browser memakai proxy `/api` |
| `JWT_SECRET` | Harus sama dengan `JWT_SECRET` di `backend/.env` dan `frontend/.env`. Compose gagal start bila kosong |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Kredensial database container |
| `DB_PORT` | Port host database (default `5432`). Ubah bila bentrok |
| `FRONTEND_URL` | URL frontend Docker untuk CORS (default `http://localhost:3001`) |

### `backend/.env`

Salin dari `backend/.env.example`.

| Variabel | Keterangan |
| --- | --- |
| `PORT` | Port API (default `5000`) |
| `DATABASE_URL` | URL PostgreSQL, contoh `postgresql://postgres:postgres@localhost:5432/audit_checklist_db?schema=public` |
| `JWT_SECRET` | Kunci JWT. **Harus sama** dengan `JWT_SECRET` di `frontend/.env` |
| `ENCRYPTION_SECRET` | Kunci enkripsi data (32 byte hex) |
| `IMAGE_CRYPTO_SECRET` | Kunci enkripsi gambar |
| `LEGACY_ENCRYPTION_SECRETS` | Kunci lama, pisah dengan koma (opsional) |
| `FRONTEND_URL` | URL frontend untuk CORS, contoh `http://localhost:3000` (Docker memakai `http://localhost:3001`) |
| `SPARKPAY_ENV`, `SPARKPAY_SERVER_KEY`, `SPARKPAY_WEBHOOK_SECRET` | Konfigurasi payment gateway |
| `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL` | Konfigurasi AI (Gemini) |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Alternatif AI lokal |

### `frontend/.env`

Salin dari `frontend/.env.example`.

| Variabel | Keterangan |
| --- | --- |
| `NEXT_PUBLIC_CARTO_API_KEY` | API key basemap peta |
| `JWT_SECRET` | Harus sama dengan `JWT_SECRET` backend |
| `NEXT_PUBLIC_API_URL` | URL API (opsional). Kosongkan agar browser memakai proxy `/api` |
| `BACKEND_INTERNAL_URL` | URL backend untuk proxy Next.js (default `http://127.0.0.1:5000`) |

## Jalankan Tanpa Docker (Development)

1. Buat database PostgreSQL bernama `audit_checklist_db`.
2. Isi `backend/.env` dan `frontend/.env` seperti tabel di atas.
3. Install dependency:
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```
4. Kirim skema Prisma ke database (sekali saja, atau saat skema berubah):
   ```bash
   cd backend && npx prisma db push
   ```
5. Jalankan backend:
   ```bash
   cd backend && npm run dev
   ```
6. Jalankan frontend di terminal lain:
   ```bash
   cd frontend && npm run dev
   ```
7. Buka `http://localhost:3000` (port dev lokal).

## Jalankan Dengan Docker

Dockerfile ada di `frontend/Dockerfile` dan `backend/Dockerfile`. `docker-compose.yml` menjalankan tiga service: `db`, `backend`, `frontend`.

1. Siapkan env. Ada tiga file:
   ```bash
   cp .env.example .env                      # untuk docker compose
   cp backend/.env.example backend/.env      # untuk backend
   cp frontend/.env.example frontend/.env    # untuk frontend
   ```
   - `.env` (root): `JWT_SECRET`, `NEXT_PUBLIC_CARTO_API_KEY`. Nilai `NEXT_PUBLIC_*` ditulis ke bundle saat **build**, jadi compose membacanya dari file ini, bukan dari `frontend/.env`.
   - `backend/.env`: `ENCRYPTION_SECRET`, `IMAGE_CRYPTO_SECRET`, `GEMINI_API_KEY`, dan `JWT_SECRET` yang **sama** dengan `.env` root. `DATABASE_URL` ditimpa otomatis ke service `db`.
   - `frontend/.env`: `JWT_SECRET` yang **sama** dengan backend.
   - Compose berhenti dengan pesan jelas bila `JWT_SECRET` di `.env` root kosong.
2. Build dan jalankan:
   ```bash
   docker compose up -d --build
   ```
   Tunggu sampai `db`, `backend`, dan `frontend` berstatus `healthy`:
   ```bash
   docker compose ps
   ```
   `frontend` baru start setelah `backend` sehat.
3. Kirim skema database. **Wajib sebelum login/daftar**, kalau tidak tabel belum ada dan API error:
   ```bash
   docker compose exec backend npx prisma db push
   ```
   Perintah ini sudah diuji dan berhasil menyamakan skema dengan database.
4. Buka `http://localhost:3001` (port Docker). API ada di `http://localhost:5000/api/health`.

Catatan port database:
- Compose memakai port host `5432`. Bila PostgreSQL lokal sudah memakai port itu, ubah `DB_PORT` di `.env` root, contoh `DB_PORT=5433`. Port di dalam container tetap `5432`.

Perintah lain:

```bash
docker compose logs -f backend     # lihat log
docker compose down                # hentikan
docker compose down -v             # hentikan dan hapus data database
```

Catatan:
- Browser memanggil API lewat proxy Next.js `/api`, lalu diteruskan ke `http://backend:5000` di dalam jaringan Docker.
- `BACKEND_INTERNAL_URL` dibaca saat **build** frontend, karena nilai rewrites disimpan di hasil build.
- Frontend dev lokal memakai port **3000**, frontend Docker memakai **3001**. Keduanya bisa dibuka bersamaan.
- Backend dev lokal dan backend Docker sama-sama memakai port **5000**, jadi jalankan salah satu saja.
- `backend` dan `frontend` punya healthcheck di compose. `frontend` menunggu `backend` sehat sebelum start.

### Build Image Secara Terpisah

```bash
# Backend
docker build -t audit-pro-backend ./backend

# Frontend (BACKEND_INTERNAL_URL diisi host backend yang dapat dijangkau container)
docker build -t audit-pro-frontend \
  --build-arg BACKEND_INTERNAL_URL=http://backend:5000 \
  --build-arg NEXT_PUBLIC_CARTO_API_KEY=<key> \
  ./frontend
```

Jalankan:

```bash
docker run -d --name backend --env-file backend/.env -p 5000:5000 audit-pro-backend
docker run -d --name frontend -p 3001:3000 audit-pro-frontend
```

## Akun Pertama (Super Admin)

Tidak ada seed atau akun bawaan. Akun pertama dibuat lewat halaman `/register`, atau lewat API.

1. Buka `http://localhost:3000/register` (dev) atau `http://localhost:3001/register` (Docker).
2. Isi nama lengkap, email, nomor telepon, nama perusahaan, dan kata sandi.
3. Aturan isian:
   - Nama lengkap: hanya huruf dan spasi.
   - Nomor telepon: hanya angka, 10–15 digit.
   - Nama perusahaan: huruf, angka, dan spasi.
   - Kata sandi: minimal 8 karakter, ada huruf kapital, ada angka, tanpa simbol.
4. Akun ini langsung menjadi **Super Admin** dan mendapat workspace default.

Lewat API:

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"fullName":"Budi Santoso","companyEmail":"budi@contoh.com","phoneNumber":"081234567890","companyName":"Toko Contoh","password":"Rahasia123"}'
```

Catatan: endpoint register terbuka tanpa token. Siapa pun yang bisa menjangkau API dapat membuat Super Admin baru. Batasi aksesnya di produksi.

## Cadangkan dan Pulihkan Database

Ganti `postgres` dan `audit_checklist_db` sesuai `POSTGRES_USER` dan `POSTGRES_DB`.

**Docker:**

```bash
# Cadangkan ke file (jalankan dari folder root project)
docker compose exec -T db pg_dump -U postgres -d audit_checklist_db > backup.sql

# Pulihkan dari file
cat backup.sql | docker compose exec -T db psql -U postgres -d audit_checklist_db
```

**PostgreSQL lokal:**

```bash
pg_dump "postgresql://postgres:postgres@localhost:5432/audit_checklist_db" > backup.sql
psql "postgresql://postgres:postgres@localhost:5432/audit_checklist_db" -f backup.sql
```

`docker compose down -v` menghapus volume `db_data`, jadi semua data hilang. Cadangkan dulu.

## Jalankan di Produksi

Mode Docker di atas dipakai apa adanya untuk development. Untuk produksi:

1. Jalankan di belakang reverse proxy (Nginx atau Caddy) dengan HTTPS. Arahkan domain ke `frontend:3000` dan `backend:5000`.
2. Set `FRONTEND_URL` ke URL asli, contoh `https://audit.perusahaan.com`.
3. Isi `JWT_SECRET` dengan nilai acak panjang, dan **samakan** di `.env` root, `backend/.env`, dan `frontend/.env`:
   ```bash
   openssl rand -hex 32
   ```
4. Isi `ENCRYPTION_SECRET` (32 byte hex) dan `IMAGE_CRYPTO_SECRET` dengan nilai acak. Jangan pakai nilai contoh dari `.env.example`.
5. Jangan publish port database. Hapus baris `ports` pada service `db` di `docker-compose.yml`.
6. Biarkan `NEXT_PUBLIC_API_URL` kosong, agar browser memakai proxy `/api` dari domain yang sama.
7. Batasi endpoint `POST /api/auth/register`, karena endpoint itu membuat Super Admin tanpa token.
8. Jadwalkan cadangan database secara rutin.

## Test dan Daftar Endpoint API

Belum ada test otomatis. `npm test` di `backend` masih placeholder, dan `frontend` belum punya script test. Pemeriksaan cepat secara manual:

```bash
curl http://localhost:5000/api/health    # harus 200
curl http://localhost:3001/api/health    # harus 200 lewat proxy Docker
curl http://localhost:3000/api/health    # harus 200 lewat proxy dev
```

Endpoint utama (semua di bawah `/api`):

| Grup | Path | Keterangan |
| --- | --- | --- |
| Auth | `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/me`, `/auth/profile` | Akun dan sesi |
| Admin | `/admins` | CRUD admin (butuh langganan aktif) |
| Store | `/stores` | CRUD toko/cabang |
| Staff | `/staff`, `/staff/my-schedules`, `/staff/schedules/:id/submit` | Staff dan pengisian audit |
| Template | `/templates` | Template checklist |
| Schedule | `/schedules` | Jadwal audit |
| Holiday | `/holidays` | Hari libur |
| Report | `/reports`, `/reports/:id`, `/reports/meta` | Laporan hasil audit |
| Dashboard | `/dashboard`, `/monitoring` | Statistik monitoring |
| Attachment | `/attachments/:id/image` | Gambar lampiran |
| Gallery | `/gallery` | Log galeri |
| AI | `/ai/ask`, `/ai/ask-stream`, `/ai/session`, `/ai/reset` | Asisten AI |
| Realtime | `/realtime/events` | Server-sent events |
| Payment | `/payment-links`, `/checkout`, `/payment-callback`, `/webhook` | SparkPay dan langganan |
| Crypto | `/crypto/encrypt`, `/crypto/decrypt` | Enkripsi data |
| Teknis | `/teknis/stats` | Statistik tim teknis |
| Health | `/health` | Cek status API |

## Port

| Service | Port |
| --- | --- |
| Frontend lokal (dev) | 3000 |
| Frontend Docker | 3001 |
| Backend API | 5000 |
| PostgreSQL | 5432 |

## Lisensi

Belum ada berkas `LICENSE` di repo ini. `backend/package.json` menulis `ISC`, sedangkan `frontend/package.json` tidak menyebut lisensi. Samakan keduanya dan tambahkan berkas `LICENSE` bila project akan dibagikan atau dipublikasikan.

## Masalah Umum

- **401/403 saat login**: `JWT_SECRET` frontend dan backend berbeda. Samakan lalu restart.
- **`Can't reach database server`**: database belum siap atau `DATABASE_URL` salah. Cek `docker compose ps` dan log `db`.
- **Halaman memanggil `127.0.0.1:5000` dari browser**: set `NEXT_PUBLIC_API_URL` kosong agar browser memakai proxy `/api`.
- **Perubahan skema tidak masuk DB**: jalankan `npx prisma db push` (atau di Docker: `docker compose exec backend npx prisma db push`).
- **Prisma Client error setelah install**: jalankan `npx prisma generate` di folder `backend`.
