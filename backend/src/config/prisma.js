const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

// Handle BigInt serialization for Express res.json()
BigInt.prototype.toJSON = function () {
  const num = Number(this);
  return Number.isSafeInteger(num) ? num : this.toString();
};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  min: 3, // Pertahankan minimal 3 koneksi hangat agar refresh tidak terkena cold-connect ~9.7s
  max: 10,
  idleTimeoutMillis: 600000, // 10 menit sebelum koneksi idle dilepas
  connectionTimeoutMillis: 20000, // Batas waktu koneksi maksimal 20 detik untuk koneksi DB remote
  keepAlive: true, // Kirim TCP keepalive agar tidak diputus firewall/router
  keepAliveInitialDelayMillis: 10000,
});

// Tangani error koneksi tak terduga agar Express tidak freeze
pool.on('error', (err) => {
  console.warn('⚠️ [PostgreSQL Pool Auto-Recover]:', err.message);
});

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

// Warm-up 3 koneksi pool saat proses backend boot & jaga tetap hangat setiap 4 menit
let warmupStarted = false;
function warmupPool() {
  if (warmupStarted) return;
  warmupStarted = true;
  Promise.all(
    Array.from({ length: 3 }, () =>
      pool.query('SELECT 1').catch((err) => {
        console.warn('⚠️ [PostgreSQL Pool Warmup]:', err.message);
      })
    )
  ).catch(() => {});

  const keepaliveTimer = setInterval(() => {
    pool.query('SELECT 1').catch(() => {});
  }, 4 * 60 * 1000);
  if (typeof keepaliveTimer.unref === 'function') {
    keepaliveTimer.unref();
  }
}

if (require.main !== module && process.env.NODE_ENV !== 'test') {
  warmupPool();
}

module.exports = prisma;
