import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Paginated } from '../../../core/api';
import {
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminPostListItem, PostStatusCounts } from './admin-posts.models';
import { AdminPostsService } from './admin-posts.service';

const post: AdminPostListItem = {
  id: 10,
  title: 'Bài viết tiếng Việt',
  languageCode: 'vi',
  author: { id: 1, fullName: 'Nguyễn Văn An' },
  category: { id: 5, name: 'Du lịch' },
  thumbnail: null,
  translations: [
    { code: 'vi', status: 'published', slug: 'bai-viet-tieng-viet' },
    { code: 'en', status: 'draft', slug: 'english-post' },
  ],
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('AdminPostsService', () => {
  let service: AdminPostsService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(AdminPostsService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('list: GET /api/v1/admin/posts với bộ lọc, trả items và meta', () => {
    const meta = { page: 2, limit: 10, total: 11, totalPages: 2 };
    let result: Paginated<AdminPostListItem> | undefined;
    service
      .list({
        status: 'draft',
        language: 'en',
        categoryId: 5,
        q: 'du lịch',
        page: 2,
      })
      .subscribe((r) => (result = r));

    const req = backend.expectOne((r) => r.url === '/api/v1/admin/posts');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.toString()).toBe(
      'status=draft&language=en&categoryId=5&q=du%20l%E1%BB%8Bch&page=2',
    );
    req.flush(apiOk([post], meta));

    expect(result).toEqual({ items: [post], meta });
  });

  it('list: không gửi bộ lọc để trống', () => {
    service.list({ q: '', categoryId: undefined, page: 1 }).subscribe();

    const req = backend.expectOne((r) => r.url === '/api/v1/admin/posts');
    expect(req.request.params.keys()).toEqual(['page']);
    req.flush(apiOk([], { page: 1, limit: 10, total: 0, totalPages: 0 }));
  });

  it('counts: chỉ gửi language, categoryId, authorId, q, bỏ status và page dù được truyền vào', () => {
    const counts: PostStatusCounts = {
      all: 4,
      draft: 1,
      published: 2,
      archived: 1,
    };
    let result: PostStatusCounts | undefined;
    // Truyền cả AdminPostQuery như màn danh sách sẽ làm: status, page phải bị bỏ (backend trả 400)
    const query = {
      status: 'draft' as const,
      page: 3,
      language: 'en',
      authorId: 3,
      q: 'abc',
    };
    service.counts(query).subscribe((r) => (result = r));

    const req = backend.expectOne(
      (r) => r.url === '/api/v1/admin/posts/counts',
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.toString()).toBe('language=en&authorId=3&q=abc');
    req.flush(apiOk(counts));

    expect(result).toEqual(counts);
  });

  it('categories: GET /api/v1/categories, chỉ giữ id và name', () => {
    let result: { id: number; name: string }[] | undefined;
    service.categories().subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/categories');
    expect(req.request.method).toBe('GET');
    req.flush(
      apiOk([{ id: 7, name: 'Du lịch', slug: 'du-lich', postCount: 2 }]),
    );

    expect(result).toEqual([{ id: 7, name: 'Du lịch' }]);
  });

  it('authors: GET /api/v1/admin/posts/authors', () => {
    const authors = [{ id: 1, fullName: 'Nguyễn Văn An' }];
    let result: unknown;
    service.authors().subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/posts/authors');
    expect(req.request.method).toBe('GET');
    req.flush(apiOk(authors));

    expect(result).toEqual(authors);
  });

  it('archive: PATCH /api/v1/admin/posts/:id/archive', () => {
    let done = false;
    service.archive(10).subscribe(() => (done = true));

    const req = backend.expectOne('/api/v1/admin/posts/10/archive');
    expect(req.request.method).toBe('PATCH');
    req.flush(apiOk(null));

    expect(done).toBe(true);
  });

  it('remove: DELETE /api/v1/admin/posts/:id', () => {
    let done = false;
    service.remove(10).subscribe(() => (done = true));

    const req = backend.expectOne('/api/v1/admin/posts/10');
    expect(req.request.method).toBe('DELETE');
    req.flush(apiOk(null));

    expect(done).toBe(true);
  });
});
