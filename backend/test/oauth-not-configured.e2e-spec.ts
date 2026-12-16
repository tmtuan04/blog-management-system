import request from 'supertest';
import { createTestApp, TestContext } from './helpers/app';

/**
 * UC20 khi chưa có app OAuth, như Google trên máy ảo (phase 5): bấm nút thì về màn
 * đăng nhập kèm lỗi, không sang trang lỗi của provider.
 */
describe('OAuth chưa cấu hình (e2e)', () => {
  let ctx: TestContext;
  const saved = { ...process.env };

  beforeAll(async () => {
    process.env.GOOGLE_CLIENT_ID = '';
    process.env.GOOGLE_CLIENT_SECRET = '';
    ctx = await createTestApp();
  });

  afterAll(async () => {
    process.env.GOOGLE_CLIENT_ID = saved.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_SECRET = saved.GOOGLE_CLIENT_SECRET;
    await ctx.app.close();
  });

  it.each(['/api/v1/auth/google', '/api/v1/auth/google/callback?code=x'])(
    'GET %s: 302 về frontend kèm OAUTH_FAILED',
    async (path) => {
      const res = await request(ctx.app.getHttpServer()).get(path).expect(302);
      const location = new URL(res.headers.location);
      expect(location.pathname).toBe('/oauth/callback');
      expect(location.searchParams.get('error')).toBe('OAUTH_FAILED');
    },
  );

  it('GitHub vẫn chuyển hướng sang GitHub', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/auth/github')
      .expect(302);
    expect(new URL(res.headers.location).host).toBe('github.com');
  });
});
