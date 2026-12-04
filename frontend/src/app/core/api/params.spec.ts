import { toParams } from './params';

describe('toParams', () => {
  it('bỏ undefined, null, chuỗi rỗng', () => {
    const params = toParams({
      q: '',
      status: undefined,
      categoryId: null,
      language: 'en',
    });
    expect(params.keys()).toEqual(['language']);
    expect(params.get('language')).toBe('en');
  });

  it('đổi số, boolean thành chuỗi, giữ 0 và false', () => {
    const params = toParams({ page: 2, limit: 0, active: false });
    expect(params.toString()).toBe('page=2&limit=0&active=false');
  });

  it('object rỗng thì không có tham số', () => {
    expect(toParams({}).keys()).toEqual([]);
  });
});
