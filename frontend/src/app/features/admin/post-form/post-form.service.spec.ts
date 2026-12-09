import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiError } from '../../../core/api';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminPostDetail } from './post-form.models';
import { PostFormService } from './post-form.service';

const detail: AdminPostDetail = {
  id: 10,
  languageCode: 'vi',
  category: { id: 3, name: 'Du lịch' },
  thumbnail: 'uploads/images/0b5f0c2e-6d55-4c6e-9a51-0e0a8b8f0c11.webp',
  translations: [
    {
      code: 'vi',
      isOriginal: true,
      title: 'Ghi chép Hà Giang',
      slug: 'ghi-chep-ha-giang',
      excerpt: null,
      content: '<p>Nội dung</p>',
      status: 'published',
      viewCount: 12,
      publishedAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const fields = {
  title: 'Ghi chép Hà Giang',
  excerpt: 'Tóm tắt',
  content: '<p>Nội dung</p>',
  status: 'draft' as const,
};

describe('PostFormService', () => {
  let service: PostFormService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(PostFormService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('get: GET /api/v1/admin/posts/:id, trả data', () => {
    let result: AdminPostDetail | undefined;
    service.get(10).subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/posts/10');
    expect(req.request.method).toBe('GET');
    req.flush(apiOk(detail));

    expect(result).toEqual(detail);
  });

  it('get: 404 thành ApiError giữ status và code', () => {
    let error: ApiError | undefined;
    service.get(99).subscribe({ error: (e: ApiError) => (error = e) });

    backend.expectOne('/api/v1/admin/posts/99').flush(apiFail('NOT_FOUND'), {
      status: 404,
      statusText: 'Not Found',
    });

    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('create: POST /api/v1/admin/posts với bài và bản gốc', () => {
    let result: AdminPostDetail | undefined;
    const body = { languageCode: 'vi', categoryId: 3, translation: fields };
    service.create(body).subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/posts');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(apiOk(detail), { status: 201, statusText: 'Created' });

    expect(result).toEqual(detail);
  });

  it('create: lỗi 400 giữ field dạng translation.title', () => {
    let error: ApiError | undefined;
    service
      .create({ languageCode: 'vi', categoryId: 3, translation: fields })
      .subscribe({ error: (e: ApiError) => (error = e) });

    backend
      .expectOne('/api/v1/admin/posts')
      .flush(
        apiFail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
          {
            field: 'translation.title',
            message: 'Tiêu đề cần từ 5 đến 255 ký tự.',
          },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );

    expect(error?.errors).toEqual([
      {
        field: 'translation.title',
        message: 'Tiêu đề cần từ 5 đến 255 ký tự.',
      },
    ]);
  });

  it('update: PATCH /api/v1/admin/posts/:id, thumbnail null là bỏ ảnh', () => {
    let result: AdminPostDetail | undefined;
    service
      .update(10, { categoryId: 4, thumbnail: null })
      .subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/posts/10');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ categoryId: 4, thumbnail: null });
    req.flush(apiOk({ ...detail, thumbnail: null }));

    expect(result?.thumbnail).toBeNull();
  });

  it('addTranslation: POST /api/v1/admin/posts/:id/translations', () => {
    let result: AdminPostDetail | undefined;
    const body = { ...fields, languageCode: 'en' };
    service.addTranslation(10, body).subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/posts/10/translations');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(apiOk(detail), { status: 201, statusText: 'Created' });

    expect(result).toEqual(detail);
  });

  it('updateTranslation: PATCH /api/v1/admin/posts/:id/translations/:code, chỉ gửi trường đã đổi', () => {
    let result: AdminPostDetail | undefined;
    service
      .updateTranslation(10, 'en', { title: 'New title', excerpt: '' })
      .subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/posts/10/translations/en');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ title: 'New title', excerpt: '' });
    req.flush(apiOk(detail));

    expect(result).toEqual(detail);
  });

  it('removeTranslation: DELETE /api/v1/admin/posts/:id/translations/:code', () => {
    let done = false;
    service.removeTranslation(10, 'en').subscribe(() => (done = true));

    const req = backend.expectOne('/api/v1/admin/posts/10/translations/en');
    expect(req.request.method).toBe('DELETE');
    req.flush(apiOk(null));

    expect(done).toBe(true);
  });

  it('mã ngôn ngữ được mã hóa trên URL', () => {
    service.removeTranslation(10, 'zh/TW').subscribe();

    backend
      .expectOne('/api/v1/admin/posts/10/translations/zh%2FTW')
      .flush(apiOk(null));
  });
});
