// PM2 (phase 5): pm2 start ecosystem.config.js --env production
// Đặt trong backend/ để cwd đúng: .env, UPLOAD_DIR=uploads và dist/main.js đều tính từ đây.
module.exports = {
  apps: [
    {
      name: 'blog-api',
      cwd: __dirname,
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '400M',
      env_production: { NODE_ENV: 'production' },
    },
  ],
};
