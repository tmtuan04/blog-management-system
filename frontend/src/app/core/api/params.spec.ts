import { pageFromParam, toParams } from './params';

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

describe('pageFromParam', () => {
  it('số nguyên dương thì giữ, còn lại về trang 1', () => {
    expect(pageFromParam('3')).toBe(3);
    expect(pageFromParam(null)).toBe(1);
    expect(pageFromParam('0')).toBe(1);
    expect(pageFromParam('-2')).toBe(1);
    expect(pageFromParam('abc')).toBe(1);
    expect(pageFromParam('1.5')).toBe(1);
  });

  it('không nhận dạng số khác của Number(): mũ, hex, khoảng trắng, số 0 đầu, vượt số nguyên an toàn', () => {
    expect(pageFromParam('1e3')).toBe(1);
    expect(pageFromParam('0x10')).toBe(1);
    expect(pageFromParam(' 5 ')).toBe(1);
    expect(pageFromParam('')).toBe(1);
    expect(pageFromParam('007')).toBe(1);
    expect(pageFromParam('99999999999999999999')).toBe(1);
  });
});
