import { convertToParamMap } from '@angular/router';
import { queryFromParams } from './admin-categories.query';

describe('queryFromParams (/admin/categories)', () => {
  const from = (params: Record<string, string>) =>
    queryFromParams(convertToParamMap(params));

  it('không có tham số: query rỗng', () => {
    expect(from({})).toEqual({ q: undefined, page: undefined });
  });

  it('q và page hợp lệ', () => {
    expect(from({ q: '  du lịch ', page: '2' })).toEqual({
      q: 'du lịch',
      page: 2,
    });
  });

  it.each(['0', '-1', '1.5', 'abc', ''])('page=%s bị bỏ', (page) => {
    expect(from({ page }).page).toBeUndefined();
  });

  it('q rỗng hoặc chỉ có khoảng trắng bị bỏ', () => {
    expect(from({ q: '   ' }).q).toBeUndefined();
  });

  it('q dài quá 100 ký tự bị cắt', () => {
    expect(from({ q: 'a'.repeat(120) }).q).toHaveLength(100);
  });
});
