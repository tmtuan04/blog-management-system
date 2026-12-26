import { convertToParamMap } from '@angular/router';
import { queryFromParams } from './admin-posts.query';

describe('queryFromParams', () => {
  it('đọc đủ bộ lọc và trang', () => {
    expect(
      queryFromParams(
        convertToParamMap({
          status: 'draft',
          language: 'en',
          categoryId: '5',
          authorId: '3',
          q: ' du lịch ',
          page: '2',
        }),
      ),
    ).toEqual({
      status: 'draft',
      language: 'en',
      categoryId: 5,
      authorId: 3,
      q: 'du lịch',
      page: 2,
    });
  });

  it('URL trống: mọi giá trị undefined (tab Tất cả, trang 1)', () => {
    expect(queryFromParams(convertToParamMap({}))).toEqual({
      status: undefined,
      language: undefined,
      categoryId: undefined,
      authorId: undefined,
      q: undefined,
      page: undefined,
    });
  });

  it('bỏ giá trị sai thay vì gửi lên backend', () => {
    const query = queryFromParams(
      convertToParamMap({
        status: 'deleted',
        language: '  ',
        categoryId: 'abc',
        authorId: '-1',
        q: '   ',
        page: '0',
      }),
    );
    expect(query).toEqual({
      status: undefined,
      language: undefined,
      categoryId: undefined,
      authorId: undefined,
      q: undefined,
      page: undefined,
    });
  });

  it.each(['-1', '1.5', '2abc', ''])('page = "%s" thì bỏ', (page) => {
    expect(queryFromParams(convertToParamMap({ page })).page).toBeUndefined();
  });

  it('cắt từ khóa còn 100 ký tự (giới hạn của backend)', () => {
    const q = queryFromParams(convertToParamMap({ q: 'a'.repeat(150) })).q;
    expect(q).toHaveLength(100);
  });
});
