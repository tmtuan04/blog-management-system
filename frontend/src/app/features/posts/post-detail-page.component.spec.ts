import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { registerAppLocales } from '../../core/i18n/locale';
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

  beforeAll(() => registerAppLocales());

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

  describe('phần đầu bài', () => {
    async function openPost(overrides: Partial<PostDetail>): Promise<void> {
      await open('huong-dan-angular');
      respond(
        'huong-dan-angular',
        apiOk({ ...post('huong-dan-angular'), ...overrides }),
      );
    }

    it('hiện subtitle, tác giả, danh mục, thời gian đọc, ngày đăng, lượt xem, số bình luận', async () => {
      await openPost({
        excerpt: 'Tóm tắt bài',
        readingMinutes: 6,
        viewCount: 120,
        commentCount: 4,
      });

      expect(el('.post-detail__subtitle')?.textContent?.trim()).toBe(
        'Tóm tắt bài',
      );
      expect(el('.post-detail__author-name')?.textContent?.trim()).toBe(
        'Nguyễn Văn An',
      );
      expect(el('.post-detail__author .avatar--initials')?.textContent).toBe(
        'NA',
      );
      const category = el('.post-detail__category');
      expect(category?.textContent?.trim()).toBe('Lập trình');
      expect(category?.getAttribute('href')).toBe('/categories/lap-trinh');
      expect(el('.text-meta')?.textContent).toContain('6');
      expect(el('time')?.getAttribute('datetime')).toBe(
        '2026-11-20T08:00:00.000Z',
      );
      expect(el('time')?.textContent?.trim()).toBe('20/11/2026');

      const actions = el('.post-detail__actions');
      expect(actions?.textContent).toContain('120');
      const comments = actions?.querySelector('a');
      expect(comments?.textContent).toContain('4');
      expect(comments?.getAttribute('href')).toBe(
        '/posts/huong-dan-angular#comments',
      );
    });

    it('không có excerpt, danh mục: ẩn subtitle, link danh mục và dấu ·', async () => {
      await openPost({ excerpt: null, category: null });

      expect(el('.post-detail__subtitle')).toBeNull();
      expect(el('.post-detail__category')).toBeNull();
      expect(el('.post-detail__sep')).toBeNull();
    });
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
