import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Paginated } from '../../../core/api';
import {
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminCategory } from './admin-categories.models';
import { AdminCategoriesService } from './admin-categories.service';

const category: AdminCategory = {
  id: 4,
  translations: [
    { code: 'vi', name: 'Lập trình', slug: 'lap-trinh' },
    { code: 'en', name: 'Programming', slug: 'programming' },
  ],
  postCount: 6,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('AdminCategoriesService', () => {
  let service: AdminCategoriesService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(AdminCategoriesService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('list: GET /api/v1/admin/categories với q và page, trả items và meta', () => {
    let result: Paginated<AdminCategory> | undefined;
    service.list({ q: 'lập', page: 2 }).subscribe((r) => (result = r));

    const req = backend.expectOne((r) => r.url === '/api/v1/admin/categories');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('lập');
    expect(req.request.params.get('page')).toBe('2');
    const meta = { page: 2, limit: 10, total: 11, totalPages: 2 };
    req.flush(apiOk([category], meta));
    expect(result).toEqual({ items: [category], meta });
  });

  it('list: không gửi q, page khi để trống', () => {
    service.list({ q: undefined, page: undefined }).subscribe();

    const req = backend.expectOne((r) => r.url === '/api/v1/admin/categories');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(apiOk([], { page: 1, limit: 10, total: 0, totalPages: 0 }));
  });

  it('create: POST body { names }, kể cả ô trống', () => {
    let result: AdminCategory | undefined;
    service
      .create({ names: { vi: 'Du lịch', en: '' } })
      .subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/categories');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ names: { vi: 'Du lịch', en: '' } });
    req.flush(apiOk(category));
    expect(result).toEqual(category);
  });

  it('update: PATCH /:id với body { names }', () => {
    service.update(4, { names: { vi: 'Lập trình', en: '' } }).subscribe();

    const req = backend.expectOne('/api/v1/admin/categories/4');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ names: { vi: 'Lập trình', en: '' } });
    req.flush(apiOk(category));
  });

  it('remove: DELETE /:id, hoàn tất không có giá trị', () => {
    let done = false;
    service.remove(4).subscribe({ complete: () => (done = true) });

    const req = backend.expectOne('/api/v1/admin/categories/4');
    expect(req.request.method).toBe('DELETE');
    req.flush(apiOk(null));
    expect(done).toBe(true);
  });
});
