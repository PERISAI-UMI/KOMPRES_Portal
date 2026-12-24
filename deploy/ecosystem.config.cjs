/**
 * Konfigurasi PM2 untuk menjalankan Portal Kompres tanpa Docker di VPS Linux.
 *
 * Pemakaian:
 *   npm run build
 *   pm2 start deploy/ecosystem.config.cjs
 *   pm2 save
 *   pm2 startup
 */

module.exports = {
  apps: [
    {
      name: 'perisai-kompres',
      cwd: './apps/kompres',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -H 127.0.0.1 -p 3000',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: '3000',
        TZ: 'Asia/Makassar',
      },
      out_file: '../../logs/kompres-out.log',
      error_file: '../../logs/kompres-err.log',
      merge_logs: true,
      time: true,
    },
  ],
};
