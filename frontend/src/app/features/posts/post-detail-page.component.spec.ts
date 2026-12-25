import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By, Title } from '@angular/platform-browser';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LanguageService } from '../../core/i18n/language.service';
import { ToastService } from '../../shared/components/toast/toast.service';
import { PostCard } from '../../core/models/post-card.model';
import { registerAppLocales } from '../../core/i18n/locale';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { CommentSectionComponent } from './comments/comment-section.component';
import { PostDetailPageComponent } from './post-detail-page.component';
import { PostDetail } from './post-detail.models';

/** Trang chủ giả, để test chuyển về `/` */
@Component({ template: '' })
class HomeStubComponent {}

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

/** Thẻ bài của `/related`: chỉ các field của `PostCard`, như API trả */
const card = (slug: string, title = `Bài ${slug}`): PostCard => {
  const p = post(slug, title);
  return {
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt,
    thumbnail: p.thumbnail,
    category: p.category,
    author: p.author,
    publishedAt: p.publishedAt,
    viewCount: p.viewCount,
    readingMinutes: p.readingMinutes,
  };
};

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
          [
            { path: '', component: HomeStubComponent },
            { path: 'posts/:slug', component: PostDetailPageComponent },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Mỗi bài tải xong đều gọi `/related`: test không kiểm tra khối này thì trả rỗng ở đây
    backend
      .match((req) => req.url.endsWith('/related'))
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(apiOk([])));
    // Khối bình luận (B5) tự tải bình luận của bản dịch: trả rỗng như trên
    backend
      .match((req) => req.url.endsWith('/comments'))
      .filter((req) => !req.cancelled)
      .forEach((req) =>
        req.flush(apiOk([], { page: 1, limit: 50, total: 0, totalPages: 0 })),
      );
    backend.verify();
    localStorage.removeItem('lang'); // language.use() ghi lại
  });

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
      expect(el('.post-detail__tags')).toBeNull();
    });
  });

  describe('ảnh bìa, nội dung, chip danh mục', () => {
    async function openPost(overrides: Partial<PostDetail>): Promise<void> {
      await open('huong-dan-angular');
      respond(
        'huong-dan-angular',
        apiOk({ ...post('huong-dan-angular'), ...overrides }),
      );
    }

    it('ảnh bìa: đường dẫn uploads/ thành /uploads/, alt rỗng', async () => {
      await openPost({ thumbnail: 'uploads/images/abc.webp' });

      const img = el('.post-detail__cover img');
      expect(img?.getAttribute('src')).toBe('/uploads/images/abc.webp');
      expect(img?.getAttribute('alt')).toBe('');
    });

    it('không có ảnh bìa: ẩn cả khối figure', async () => {
      await openPost({ thumbnail: null });

      expect(el('.post-detail__cover')).toBeNull();
    });

    it('nội dung: giữ mọi thẻ backend cho phép (phase 3 mục 3.7, common/utils/html-sanitize.ts)', async () => {
      const allowed = [
        '<h2>H2</h2>',
        '<h3>H3</h3>',
        '<p><strong>đậm</strong> <b>b</b> <em>nghiêng</em> <i>i</i> <u>gạch</u><br>xuống dòng</p>',
        '<figure><img src="/uploads/images/y.webp" alt=""><figcaption>chú thích</figcaption></figure>',
        '<ul><li>một</li></ul>',
        '<ol><li>hai</li></ol>',
        '<blockquote>trích dẫn</blockquote>',
        '<p><a href="https://angular.dev">link</a></p>',
        '<p><img src="/uploads/images/x.webp" alt="ảnh"></p>',
        '<pre><code>ng serve</code></pre>',
      ].join('');
      await openPost({ content: allowed });

      const content = el('.post-detail__content.prose');
      for (const tag of [
        'h2',
        'h3',
        'strong',
        'b',
        'em',
        'i',
        'u',
        'figure > figcaption',
        'br',
        'ul > li',
        'ol > li',
        'blockquote',
        'pre > code',
      ]) {
        expect(content?.querySelector(tag), tag).not.toBeNull();
      }
      expect(content?.querySelector('a')?.getAttribute('href')).toBe(
        'https://angular.dev',
      );
      expect(content?.querySelector('p > img')?.getAttribute('src')).toBe(
        '/uploads/images/x.webp',
      );
    });

    it('nội dung: Angular lọc thêm script, thuộc tính on*, link javascript:', async () => {
      await openPost({
        content:
          '<p onclick="alert(1)">a</p><script>alert(2)</script><a href="javascript:alert(3)">b</a>',
      });

      const content = el('.post-detail__content');
      expect(content?.querySelector('script')).toBeNull();
      expect(content?.querySelector('p')?.hasAttribute('onclick')).toBe(false);
      // Angular không bỏ link mà thêm tiền tố `unsafe:`: trình duyệt không chạy được
      expect(content?.querySelector('a')?.getAttribute('href')).toBe(
        'unsafe:javascript:alert(3)',
      );
    });

    it('chip danh mục: link tới /categories/:slug', async () => {
      await openPost({});

      const chip = el('.post-detail__tags .category-chip');
      expect(chip?.textContent?.trim()).toBe('Lập trình');
      expect(chip?.getAttribute('href')).toBe('/categories/lap-trinh');
    });
  });

  describe('dòng "Bài viết này có ở các ngôn ngữ"', () => {
    const twoLanguages = [
      { code: 'vi', name: 'Tiếng Việt', slug: 'huong-dan-angular' },
      { code: 'en', name: 'English', slug: 'angular-guide' },
    ];

    async function openPost(
      availableLanguages: PostDetail['availableLanguages'],
    ): Promise<void> {
      await open('huong-dan-angular');
      respond(
        'huong-dan-angular',
        apiOk({ ...post('huong-dan-angular'), availableLanguages }),
      );
    }

    it('bài chỉ có một ngôn ngữ: ẩn cả dòng', async () => {
      await openPost([twoLanguages[0]]);

      expect(el('.post-detail__languages')).toBeNull();
    });

    it('ngôn ngữ đang chọn là chữ có aria-current, ngôn ngữ khác là link tới slug của bản dịch', async () => {
      await openPost(twoLanguages);

      const current = el('.post-detail__language-current');
      expect(current?.textContent?.trim()).toBe('Tiếng Việt');
      expect(current?.getAttribute('aria-current')).toBe('true');

      const links = el('.post-detail__languages')?.querySelectorAll('a');
      expect(links?.length).toBe(1);
      const en = links?.[0];
      expect(en?.textContent?.trim()).toBe('English');
      expect(en?.getAttribute('href')).toBe('/posts/angular-guide');
      expect(en?.getAttribute('hreflang')).toBe('en');
      expect(en?.getAttribute('lang')).toBe('en');
    });

    it('bấm ngôn ngữ khác: gọi language.use(code), không tự điều hướng', async () => {
      const use = vi
        .spyOn(TestBed.inject(LanguageService), 'use')
        .mockResolvedValue();
      await openPost(twoLanguages);

      const event = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
      });
      el('.post-detail__languages a')?.dispatchEvent(event);
      await harness.fixture.whenStable();

      expect(use).toHaveBeenCalledWith('en');
      expect(event.defaultPrevented).toBe(true);
      expect(TestBed.inject(Router).url).toBe('/posts/huong-dan-angular');
      // backend.verify() ở afterEach: không có request slug mới
    });
  });

  describe('chỗ đặt khối bình luận (UC08, việc B5)', () => {
    it('đặt khối sau nội dung, trước bài liên quan, truyền input theo bản dịch đang xem', async () => {
      await open('huong-dan-angular');
      respond(
        'huong-dan-angular',
        apiOk({
          ...post('huong-dan-angular'),
          translationId: 42,
          commentCount: 5,
        }),
      );

      const section = harness.fixture.debugElement.query(
        By.directive(CommentSectionComponent),
      );
      const comments = section.componentInstance as CommentSectionComponent;
      expect(comments.translationId()).toBe(42);
      expect(comments.commentCount()).toBe(5);

      // Gửi, xóa bình luận: số trên đầu bài đổi theo, không tải lại bài hay bài liên quan
      comments.commentCount.set(6);
      harness.detectChanges();
      expect(el('.post-detail__actions a')?.textContent).toContain('6');

      await harness.fixture.whenStable();
      backend
        .expectOne('/api/v1/posts/huong-dan-angular/related')
        .flush(apiOk([card('bai-a')]));
      harness.detectChanges();
      const order = Array.from(
        el('.post-detail')?.querySelectorAll(
          '.post-detail__content, app-comment-section, [aria-labelledby="relatedHeading"]',
        ) ?? [],
      ).map((node) => node.tagName.toLowerCase());
      expect(order).toEqual(['div', 'app-comment-section', 'section']);
    });

    it('link số bình luận trên đầu bài trỏ tới tiêu đề #comments, tiêu đề có số bình luận', async () => {
      await open('huong-dan-angular');
      respond(
        'huong-dan-angular',
        apiOk({ ...post('huong-dan-angular'), commentCount: 3 }),
      );

      const link = el('.post-detail__actions a');
      const fragment = link?.getAttribute('href')?.split('#')[1];
      const heading = el(`#${fragment}`);
      expect(heading?.tagName).toBe('H2');
      expect(heading?.closest('section')?.getAttribute('aria-labelledby')).toBe(
        'comments',
      );
      expect(heading?.textContent?.replace(/\s+/g, ' ').trim()).toContain(
        '(3)',
      );
    });

    it('đang tải, 404: chưa có khối bình luận', async () => {
      await open('khong-co');
      expect(el('app-comment-section')).toBeNull();
      respond('khong-co', apiFail('NOT_FOUND'), 404);
      expect(el('app-comment-section')).toBeNull();
    });
  });

  describe('bài viết cùng danh mục', () => {
    function respondRelated(slug: string, body: object, status = 200): void {
      backend
        .expectOne(`/api/v1/posts/${slug}/related`)
        .flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
      harness.detectChanges();
    }

    async function openReady(slug: string): Promise<void> {
      await open(slug);
      respond(slug, apiOk(post(slug)));
      await harness.fixture.whenStable(); // chạy phần theo dõi `state` để gọi `/related`
    }

    it('bài tải xong: gọi /related theo slug, hiện thẻ grid trong lưới 2 cột', async () => {
      await openReady('huong-dan-angular');
      respondRelated(
        'huong-dan-angular',
        apiOk([card('bai-a', 'Bài A'), card('bai-b', 'Bài B')]),
      );

      const section = el('section[aria-labelledby="relatedHeading"]');
      expect(section?.querySelector('h2#relatedHeading')).not.toBeNull();
      const cards = section?.querySelectorAll(
        '.row.row-cols-1.row-cols-md-2 > .col > app-post-card .post-card--grid',
      );
      expect(cards?.length).toBe(2);
      const title = cards?.[0].querySelector('.post-card__title a');
      expect(title?.textContent?.trim()).toBe('Bài A');
      expect(title?.getAttribute('href')).toBe('/posts/bai-a');
    });

    it('không có bài liên quan: ẩn cả khối', async () => {
      await openReady('huong-dan-angular');
      respondRelated('huong-dan-angular', apiOk([]));

      expect(el('section[aria-labelledby="relatedHeading"]')).toBeNull();
    });

    it('/related lỗi 5xx: ẩn khối, bài vẫn hiện', async () => {
      await openReady('huong-dan-angular');
      respondRelated('huong-dan-angular', apiFail('INTERNAL_ERROR'), 500);

      expect(el('section[aria-labelledby="relatedHeading"]')).toBeNull();
      expect(el('.post-detail__title')).not.toBeNull();
    });

    it('bài 404: không gọi /related', async () => {
      await open('khong-co');
      respond('khong-co', apiFail('NOT_FOUND'), 404);
      await harness.fixture.whenStable();

      backend.expectNone('/api/v1/posts/khong-co/related');
    });

    it('bấm sang bài liên quan: ẩn danh sách cũ ngay, tải bài liên quan của bài mới', async () => {
      await openReady('bai-a');
      respondRelated('bai-a', apiOk([card('bai-b', 'Bài B')]));

      await open('bai-b');
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(el('section[aria-labelledby="relatedHeading"]')).toBeNull();

      respond('bai-b', apiOk(post('bai-b')));
      await harness.fixture.whenStable();
      respondRelated('bai-b', apiOk([card('bai-a', 'Bài A')]));
      expect(
        el('#relatedHeading + .row .post-card__title')?.textContent?.trim(),
      ).toBe('Bài A');
    });
  });

  describe('đổi ngôn ngữ (UC09, mục 3.4)', () => {
    const twoLanguages = [
      { code: 'vi', name: 'Tiếng Việt', slug: 'huong-dan-angular' },
      { code: 'en', name: 'English', slug: 'angular-guide' },
    ];

    /** Đổi ngôn ngữ như bộ chọn trên header, rồi chạy phần theo dõi `language.current` */
    async function changeLanguage(code: string): Promise<void> {
      await TestBed.inject(LanguageService).use(code);
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    }

    function expectRequest(slug: string, language: string) {
      const req = backend.expectOne(`/api/v1/posts/${slug}`);
      expect(req.request.headers.get('Accept-Language')).toBe(language);
      return req;
    }

    it('bài có bản dịch: chuyển sang slug của bản dịch (thay URL), tải bằng ngôn ngữ mới', async () => {
      await open('huong-dan-angular');
      respond(
        'huong-dan-angular',
        apiOk({
          ...post('huong-dan-angular'),
          availableLanguages: twoLanguages,
        }),
      );
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

      await changeLanguage('en');

      expect(navigate).toHaveBeenCalledWith(['/posts', 'angular-guide'], {
        replaceUrl: true,
      });
      expect(TestBed.inject(Router).url).toBe('/posts/angular-guide');
      expectRequest('angular-guide', 'en').flush(
        apiOk(post('angular-guide', 'Angular guide')),
      );
      harness.detectChanges();
      expect(el('.post-detail__title')?.textContent?.trim()).toBe(
        'Angular guide',
      );
    });

    it('bài không có bản dịch ở ngôn ngữ mới: về trang chủ (thay URL), không gọi API', async () => {
      await open('huong-dan-angular');
      respond('huong-dan-angular', apiOk(post('huong-dan-angular')));
      const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

      await changeLanguage('en');

      expect(navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
      expect(TestBed.inject(Router).url).toBe('/');
      // backend.verify() ở afterEach: không có request bài
    });

    it('bài không có bản dịch ở ngôn ngữ mới: toast info kèm tên ngôn ngữ', async () => {
      const language = TestBed.inject(LanguageService);
      vi.spyOn(language, 'languages').mockReturnValue([
        { code: 'vi', name: 'Tiếng Việt', isDefault: true },
        { code: 'en', name: 'English', isDefault: false },
      ]);
      const info = vi.spyOn(TestBed.inject(ToastService), 'info');
      await open('huong-dan-angular');
      respond('huong-dan-angular', apiOk(post('huong-dan-angular')));

      await changeLanguage('en');

      expect(info).toHaveBeenCalledOnce();
      expect(info).toHaveBeenCalledWith('post.no_translation', {
        language: 'English',
      });
    });

    it('không biết tên ngôn ngữ (danh sách chưa tải được): toast dùng mã ngôn ngữ', async () => {
      vi.spyOn(TestBed.inject(LanguageService), 'languages').mockReturnValue(
        [],
      );
      const info = vi.spyOn(TestBed.inject(ToastService), 'info');
      await open('huong-dan-angular');
      respond('huong-dan-angular', apiOk(post('huong-dan-angular')));

      await changeLanguage('en');

      expect(info).toHaveBeenCalledWith('post.no_translation', {
        language: 'en',
      });
    });

    it('bài có bản dịch ở ngôn ngữ mới: không hiện toast', async () => {
      const info = vi.spyOn(TestBed.inject(ToastService), 'info');
      await open('huong-dan-angular');
      respond(
        'huong-dan-angular',
        apiOk({
          ...post('huong-dan-angular'),
          availableLanguages: twoLanguages,
        }),
      );

      await changeLanguage('en');
      expectRequest('angular-guide', 'en').flush(
        apiOk(post('angular-guide', 'Angular guide')),
      );

      expect(info).not.toHaveBeenCalled();
    });

    it('bản dịch trùng slug (slug chỉ duy nhất trong cùng ngôn ngữ): URL giữ nguyên, tải lại bằng ngôn ngữ mới', async () => {
      await open('angular');
      respond(
        'angular',
        apiOk({
          ...post('angular'),
          availableLanguages: [
            { code: 'vi', name: 'Tiếng Việt', slug: 'angular' },
            { code: 'en', name: 'English', slug: 'angular' },
          ],
        }),
      );

      await changeLanguage('en');

      expect(TestBed.inject(Router).url).toBe('/posts/angular');
      expectRequest('angular', 'en').flush(apiOk(post('angular', 'Angular')));
      harness.detectChanges();
      expect(el('.post-detail__title')?.textContent?.trim()).toBe('Angular');
    });

    it('đang ở màn 404: tải lại slug đó bằng ngôn ngữ mới (link bản en mở khi đang chọn vi)', async () => {
      await open('angular-guide');
      respond('angular-guide', apiFail('NOT_FOUND'), 404);

      await changeLanguage('en');

      expect(TestBed.inject(Router).url).toBe('/posts/angular-guide');
      expectRequest('angular-guide', 'en').flush(
        apiOk(post('angular-guide', 'Angular guide')),
      );
      harness.detectChanges();
      expect(el('app-error-page')).toBeNull();
      expect(el('.post-detail__title')?.textContent?.trim()).toBe(
        'Angular guide',
      );
    });

    it('đổi ngôn ngữ khi đang tải: hủy request mang ngôn ngữ cũ, gọi lại bằng ngôn ngữ mới', async () => {
      await open('angular');

      await changeLanguage('en');

      const reqs = backend.match('/api/v1/posts/angular');
      expect(reqs.length).toBe(2);
      expect(reqs[0].cancelled).toBe(true);
      expect(reqs[1].request.headers.get('Accept-Language')).toBe('en');
      reqs[1].flush(apiOk(post('angular', 'Angular')));
      harness.detectChanges();
      expect(el('.post-detail__title')?.textContent?.trim()).toBe('Angular');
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
