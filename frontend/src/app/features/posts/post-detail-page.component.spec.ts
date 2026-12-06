import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { PostDetailPageComponent } from './post-detail-page.component';
import { PostDetail } from './post-detail.models';

const post = (slug: string, title = `Bài ${slug}`): PostDetail => ({
  slug,
  title,
  excerpt: null,
  thumbnail: null,
  category: { name: 'Lập trình', slug: 'lap-trinh' },
  author: { fullName: 'Nguyễn Văn An', avatar: null },
  publishedAt: '2026-11-20T08:00:00.000Z',
  viewCount: 12,
  readingMinutes: 3,
  translationId: 7,
  content: '<p>Nội dung</p>',
  commentCount: 0,
  availableLanguages: [{ code: 'vi', name: 'Tiếng Việt', slug }],
  canDeleteComments: false,
});

describe('PostDetailPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        // Như app.config.ts: tham số route vào thẳng input `slug`
        provideRouter(
          [{ path: 'posts/:slug', component: PostDetailPageComponent }],
          withComponentInputBinding(),
        ),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  function el(selector: string): HTMLElement | null {
    return (harness.fixture.nativeElement as HTMLElement).querySelector(
      selector,
    );
  }

  /** Mở URL, chưa trả response */
  async function open(slug: string): Promise<void> {
    await harness.navigateByUrl(`/posts/${slug}`);
    harness.detectChanges();
  }

  function respond(slug: string, body: object, status = 200): void {
    backend
      .expectOne(`/api/v1/posts/${slug}`)
      .flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
    harness.detectChanges();
  }

  it('đang tải: hiện placeholder, aria-busy', async () => {
    await open('huong-dan-angular');

    expect(el('.post-detail[aria-busy="true"]')).not.toBeNull();
    expect(el('.placeholder')).not.toBeNull();

    respond('huong-dan-angular', apiOk(post('huong-dan-angular')));
  });

  it('tải xong: hiện tiêu đề bài, đặt <title>', async () => {
    await open('huong-dan-angular');
    respond(
      'huong-dan-angular',
      apiOk(post('huong-dan-angular', 'Hướng dẫn Angular')),
    );

    expect(el('.post-detail__title')?.textContent?.trim()).toBe(
      'Hướng dẫn Angular',
    );
    expect(el('.placeholder')).toBeNull();
    expect(TestBed.inject(Title).getTitle()).toContain('Hướng dẫn Angular');
  });

  it('404: hiện màn 404 tại chỗ, không có khung bài', async () => {
    await open('khong-co');
    respond('khong-co', apiFail('NOT_FOUND'), 404);

    expect(el('app-error-page')).not.toBeNull();
    expect(el('.not-found__code')?.textContent?.trim()).toBe('404');
    expect(el('.site-body')).toBeNull();
  });

  it('lỗi 5xx: không hiện 404, phần thân để trống (toast do interceptor hiện)', async () => {
    await open('huong-dan-angular');
    respond('huong-dan-angular', apiFail('INTERNAL_ERROR'), 500);

    expect(el('app-error-page')).toBeNull();
    expect(el('.site-body__main')?.children.length).toBe(0);
  });

  it('đổi slug trên cùng màn: hủy request cũ, chỉ hiện bài mới', async () => {
    await open('bai-a');
    await open('bai-b');

    const first = backend.expectOne('/api/v1/posts/bai-a');
    expect(first.cancelled).toBe(true);
    respond('bai-b', apiOk(post('bai-b', 'Bài B')));

    expect(el('.post-detail__title')?.textContent?.trim()).toBe('Bài B');
  });

  it('đổi slug sau khi 404: tải được bài mới', async () => {
    await open('khong-co');
    respond('khong-co', apiFail('NOT_FOUND'), 404);
    await open('bai-b');
    respond('bai-b', apiOk(post('bai-b', 'Bài B')));

    expect(el('app-error-page')).toBeNull();
    expect(el('.post-detail__title')?.textContent?.trim()).toBe('Bài B');
  });
});
