/**
 * Chạy một lần trước mọi test: backend phải đang chạy, nếu không thì báo rõ thay vì để từng test hết giờ.
 * Gọi thẳng cổng 3000 vì lúc này frontend (proxy) có thể chưa bật xong.
 */
const API = process.env['E2E_API_URL'] ?? 'http://localhost:3000/api/v1';

export default async function globalSetup(): Promise<void> {
  try {
    const res = await fetch(`${API}/languages`);
    if (res.ok) return;
    throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw new Error(
      `Không gọi được backend ở ${API} (${String(err)}).\n` +
        'Bật backend ở chế độ test trên blog_test trước (docs/phase-3-backend.md mục 6.4): ' +
        'cd backend && NODE_ENV=test UPLOAD_DIR=uploads/test npm run start:dev.',
      { cause: err },
    );
  }
}
