import { convertToParamMap } from '@angular/router';
import { queryFromParams } from './admin-users.query';

describe('queryFromParams (/admin/users)', () => {
  const from = (params: Record<string, string>) =>
    queryFromParams(convertToParamMap(params));

  it('không có tham số: query rỗng', () => {
    expect(from({})).toEqual({
      q: undefined,
      role: undefined,
      isActive: undefined,
      page: undefined,
    });
  });

  it('q, role, isActive và page hợp lệ', () => {
    expect(
      from({ q: '  an ', role: 'blog_owner', isActive: 'false', page: '2' }),
    ).toEqual({ q: 'an', role: 'blog_owner', isActive: false, page: 2 });
  });

  it('isActive=true là đang hoạt động, false là đã khóa', () => {
    expect(from({ isActive: 'true' }).isActive).toBe(true);
    expect(from({ isActive: 'false' }).isActive).toBe(false);
  });

  it.each(['1', 'yes', 'TRUE', ''])('isActive=%s bị bỏ', (isActive) => {
    expect(from({ isActive }).isActive).toBeUndefined();
  });

  it.each(['admin', 'Super_Admin', ''])('role=%s bị bỏ', (role) => {
    expect(from({ role }).role).toBeUndefined();
  });

  it.each(['0', '-1', '1.5', 'abc', '', '99999999999999999999'])(
    'page=%s bị bỏ',
    (page) => {
      expect(from({ page }).page).toBeUndefined();
    },
  );

  it('q rỗng hoặc chỉ khoảng trắng bị bỏ, quá 100 ký tự bị cắt', () => {
    expect(from({ q: '   ' }).q).toBeUndefined();
    expect(from({ q: 'a'.repeat(120) }).q).toHaveLength(100);
  });
});
