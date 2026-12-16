import { adminInputErrors, adminInputFromEnv, toAdminDto } from './admin-input';

const VALID = {
  fullName: 'Quản Trị',
  email: 'admin@example.com',
  password: 'matkhau123',
};

describe('admin-input (npm run admin:create)', () => {
  it('hợp lệ: không có lỗi, luôn là super_admin, email và họ tên được chuẩn hóa', async () => {
    const input = {
      ...VALID,
      fullName: '  Quản Trị ',
      email: ' Admin@Example.com ',
    };
    expect(await adminInputErrors(input)).toEqual({});
    expect(toAdminDto(input)).toEqual({ ...VALID, role: 'super_admin' });
  });

  it.each([
    ['fullName', 'A', 'Họ tên từ 2 đến 150 ký tự.'],
    ['email', 'khong-phai-email', 'Email không hợp lệ.'],
    ['password', 'abc123', 'Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.'],
    ['password', 'chicochu', 'Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.'],
    ['password', `a1${'x'.repeat(71)}`, 'Mật khẩu tối đa 72 ký tự.'],
  ])('%s = "%s": báo lỗi như UC01', async (field, value, message) => {
    expect(await adminInputErrors({ ...VALID, [field]: value })).toEqual({
      [field]: message,
    });
  });

  it('thiếu trường: báo lỗi từng trường', async () => {
    expect(Object.keys(await adminInputErrors({})).sort()).toEqual([
      'email',
      'fullName',
      'password',
    ]);
  });

  it('đọc biến môi trường, biến trống coi như chưa đặt để còn hỏi', () => {
    expect(
      adminInputFromEnv({
        ADMIN_NAME: 'Quản Trị',
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PASSWORD: '',
      }),
    ).toEqual({
      fullName: 'Quản Trị',
      email: 'admin@example.com',
      password: undefined,
    });
  });
});
