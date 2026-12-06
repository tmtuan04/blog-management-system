import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiError } from '../../core/api';
import { PostCard } from '../../core/models/post-card.model';
import {
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { PostDetail } from './post-detail.models';
import { PostsService } from './posts.service';

const card: PostCard = {
  slug: 'lam-quen-voi-typescript',
  title: 'Làm quen với TypeScript',
  excerpt: null,
  thumbnail: null,
  category: { name: 'Lập trình', slug: 'lap-trinh' },
  author: { fullName: 'Nguyễn Văn An', avatar: null },
  publishedAt: '2026-11-20T08:00:00.000Z',
  viewCount: 12,
  readingMinutes: 3,
};

const post: PostDetail = {
  ...card,
  slug: 'huong-dan-angular',
  title: 'Hướng dẫn Angular',
  translationId: 7,
  content: '<p>Nội dung</p>',
  commentCount: 4,
  availableLanguages: [
    { code: 'vi', name: 'Tiếng Việt', slug: 'huong-dan-angular' },
    { code: 'en', name: 'English', slug: 'angular-guide' },
  ],
  canDeleteComments: false,
};

describe('PostsService', () => {
  let service: PostsService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(PostsService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('getBySlug: GET /api/v1/posts/:slug, trả data', () => {
    let result: PostDetail | undefined;
    service.getBySlug('huong-dan-angular').subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/posts/huong-dan-angular');
    expect(req.request.method).toBe('GET');
    req.flush(apiOk(post));

    expect(result).toEqual(post);
  });

  it('getBySlug: mã hóa slug trên URL', () => {
    service.getBySlug('a/b?c').subscribe();

    backend.expectOne('/api/v1/posts/a%2Fb%3Fc').flush(apiOk(post));
  });

  it('getBySlug: 404 thành ApiError NOT_FOUND để màn hiện 404 tại chỗ', () => {
    let error: ApiError | undefined;
    service.getBySlug('khong-co').subscribe({
      error: (e: ApiError) => (error = e),
    });

    backend
      .expectOne('/api/v1/posts/khong-co')
      .flush(
        { success: false, code: 'NOT_FOUND', message: 'Không tìm thấy' },
        { status: 404, statusText: 'Not Found' },
      );

    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('getRelated: GET /api/v1/posts/:slug/related, trả danh sách thẻ bài', () => {
    let result: PostCard[] | undefined;
    service.getRelated('huong-dan-angular').subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/posts/huong-dan-angular/related');
    expect(req.request.method).toBe('GET');
    req.flush(apiOk([card]));

    expect(result).toEqual([card]);
  });
});
