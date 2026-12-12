import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LanguageService } from '../../core/i18n/language.service';
import { registerAppLocales } from '../../core/i18n/locale';
import { PostCard } from '../../core/models/post-card.model';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { ToastService } from '../../shared/components/toast/toast.service';
import { CategoryDetail } from './categories.models';
import { CategoryPageComponent } from './category-page.component';

/** Trang chủ giả, để test chuyển về `/` */
@Component({ template: '' })
class HomeStubComponent {}

const card = (slug: string): PostCard => ({
  slug,
  title: `Bài ${slug}`,
  excerpt: 'Tóm tắt',
  thumbnail: null,
  category: { name: 'Lập trình', slug: 'lap-trinh' },
  author: { fullName: 'Nguyễn Văn An', avatar: null },
  publishedAt: '2026-11-20T08:00:00.000Z',
  viewCount: 12,
  readingMinutes: 3,
});

const detail = (
  slug: string,
  name = 'Lập trình',
  translations = [
    { code: 'vi', slug: 'lap-trinh' },
    { code: 'en', slug: 'programming' },
  ],
): CategoryDetail => ({ id: 1, name, slug, postCount: 12, translations });

const meta = (page: number, total: number) => ({
  page,
  limit: 10,
  total,
  totalPages: Math.ceil(total / 10),
});

describe('CategoryPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        provideRouter(
          [
            { path: '', component: HomeStubComponent },
            { path: 'categories/:slug', component: CategoryPageComponent },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Chip danh mục, sidebar: test không kiểm tra thì trả rỗng ở đây
    backend
      .match(
        (req) =>
          req.url === '/api/v1/categories' ||
          req.url === '/api/v1/posts/popular',
      )
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(apiOk([])));
    backend.verify();
    localStorage.removeItem('lang'); // language.use() ghi lại
  });

  function el(selector: string): HTMLElement | null {
    return (harness.fixture.nativeElement as HTMLElement).querySelector(
      selector,
    );
  }

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  function respondDetail(slug: string, body: object, status = 200): void {
    backend
      .expectOne(`/api/v1/categories/${slug}`)
      .flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
    harness.detectChanges();
  }

  function toastKeys(): string[] {
    return TestBed.inject(ToastService)
      .toasts()
      .map((toast) => toast.key);
  }

  function postsRequest(slug: string, page: number) {
    return backend.expectOne(
      (req) =>
        req.url === `/api/v1/categories/${slug}/posts` &&
        req.params.get('page') === String(page),
    );
  }

  function respondPosts(
    slug: string,
    page: number,
    items: PostCard[],
    total: number,
  ): void {
    postsRequest(slug, page).flush(apiOk(items, meta(page, total)));
    harness.detectChanges();
  }

  it('tải xong: tên danh mục, số bài, thẻ bài, chip đang xem được tô, đặt <title>', async () => {
    await open('/categories/lap-trinh');
    backend
      .expectOne('/api/v1/categories')
      .flush(
        apiOk([{ id: 1, name: 'Lập trình', slug: 'lap-trinh', postCount: 12 }]),
      );
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    respondPosts('lap-trinh', 1, [card('a'), card('b')], 2);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(el('.category-head__title')?.textContent?.trim()).toBe('Lập trình');
    expect(el('.category-head')?.textContent).toContain('12');
    expect(
      harness.fixture.nativeElement.querySelectorAll('.post-list app-post-card')
        .length,
    ).toBe(2);
    expect(el('.category-chip.is-active')?.textContent?.trim()).toBe(
      'Lập trình',
    );
    expect(TestBed.inject(Title).getTitle()).toContain('Lập trình');
  });

  it('slug không có: màn 404 tại chỗ, không có khung trang', async () => {
    await open('/categories/khong-co');
    respondDetail('khong-co', apiFail('NOT_FOUND'), 404);
    backend
      .expectOne('/api/v1/categories/khong-co/posts?page=1')
      .flush(apiFail('NOT_FOUND'), { status: 404, statusText: 'Not Found' });
    harness.detectChanges();

    expect(el('app-error-page')).not.toBeNull();
    expect(el('.site-body')).toBeNull();
    // 404 là màn riêng, không thêm toast
    expect(toastKeys()).toEqual([]);
  });

  it('danh mục chưa có bài: trạng thái rỗng và nút về trang chủ', async () => {
    await open('/categories/tin-tuc');
    respondDetail('tin-tuc', apiOk(detail('tin-tuc', 'Tin tức')));
    respondPosts('tin-tuc', 1, [], 0);

    expect(el('.empty-state')).not.toBeNull();
    expect(el('.empty-state a')?.getAttribute('href')).toBe('/');
    expect(el('.pagination-bar')).toBeNull();
  });

  it('?page=2: tải trang 2, <title> vẫn là tên danh mục', async () => {
    await open('/categories/lap-trinh?page=2');
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    respondPosts('lap-trinh', 2, [card('x')], 11);

    expect(el('.pagination-bar')?.textContent).toContain('11–11 / 11');
    expect(TestBed.inject(Title).getTitle()).toContain('Lập trình');
  });

  it('?page= vượt trang cuối: chuyển về trang cuối, thay URL', async () => {
    await open('/categories/lap-trinh?page=9');
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    respondPosts('lap-trinh', 9, [], 25);
    await harness.fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ replaceUrl: true }),
    );
    expect(TestBed.inject(Router).url).toBe('/categories/lap-trinh?page=3');
    respondPosts('lap-trinh', 3, [card('cuoi')], 25);
    expect(
      harness.fixture.nativeElement.querySelectorAll('.post-list app-post-card')
        .length,
    ).toBe(1);
  });

  it('lỗi 4xx (429): một toast error.<code>, không hiện trạng thái rỗng', async () => {
    await open('/categories/lap-trinh');
    const tooMany = { status: 429, statusText: 'Too Many Requests' };
    backend
      .expectOne('/api/v1/categories/lap-trinh')
      .flush(apiFail('TOO_MANY_REQUESTS'), tooMany);
    postsRequest('lap-trinh', 1).flush(apiFail('TOO_MANY_REQUESTS'), tooMany);
    harness.detectChanges();

    expect(el('app-post-card-skeleton')).toBeNull();
    expect(el('.empty-state')).toBeNull();
    expect(el('app-error-page')).toBeNull();
    // Hai request cùng lỗi: ToastService không hiện trùng
    expect(toastKeys()).toEqual(['error.too_many_requests']);
  });

  it('lỗi 5xx ở danh sách bài: chỉ một toast (của errorInterceptor), không hiện trạng thái rỗng', async () => {
    await open('/categories/lap-trinh');
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    postsRequest('lap-trinh', 1).flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Internal Server Error',
    });
    harness.detectChanges();

    expect(el('.category-head__title')?.textContent?.trim()).toBe('Lập trình');
    expect(el('app-post-card-skeleton')).toBeNull();
    expect(el('.empty-state')).toBeNull();
    expect(toastKeys().length).toBe(1);
  });

  it('bấm chip danh mục khác: tải lại đầu trang và danh sách, đặt lại <title>', async () => {
    await open('/categories/lap-trinh');
    backend.expectOne('/api/v1/categories').flush(
      apiOk([
        { id: 1, name: 'Lập trình', slug: 'lap-trinh', postCount: 12 },
        { id: 2, name: 'Du lịch', slug: 'du-lich', postCount: 3 },
      ]),
    );
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    respondPosts('lap-trinh', 1, [card('a')], 1);

    const chips = harness.fixture.nativeElement.querySelectorAll(
      'main .category-chip',
    ) as NodeListOf<HTMLAnchorElement>;
    chips[2].click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/categories/du-lich');
    // Đang tải: không còn tên, thẻ bài của danh mục cũ
    expect(el('h1.category-head__title')).toBeNull();
    expect(el('app-post-card-skeleton')).not.toBeNull();
    respondDetail('du-lich', apiOk(detail('du-lich', 'Du lịch')));
    respondPosts('du-lich', 1, [card('b')], 1);
    expect(el('.category-head__title')?.textContent?.trim()).toBe('Du lịch');
    expect(el('main .category-chip.is-active')?.textContent?.trim()).toBe(
      'Du lịch',
    );
    expect(TestBed.inject(Title).getTitle()).toContain('Du lịch');
  });

  it('sidebar: "Đọc nhiều nhất" và danh mục có số bài', async () => {
    await open('/categories/lap-trinh');
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    respondPosts('lap-trinh', 1, [card('a')], 1);
    backend
      .expectOne('/api/v1/posts/popular?limit=5')
      .flush(apiOk([card('hot')]));
    backend
      .expectOne('/api/v1/categories')
      .flush(
        apiOk([{ id: 1, name: 'Lập trình', slug: 'lap-trinh', postCount: 12 }]),
      );
    harness.detectChanges();

    expect(
      harness.fixture.nativeElement.querySelectorAll(
        '.site-body__aside app-post-card',
      ).length,
    ).toBe(1);
    expect(
      el('.site-body__aside .category-chips--wrap .category-chip')?.textContent,
    ).toContain('12');
  });

  describe('đổi ngôn ngữ (UC09, mục 3.4)', () => {
    async function changeLanguage(code: string): Promise<void> {
      await TestBed.inject(LanguageService).use(code);
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    }

    it('có slug ở ngôn ngữ mới: chuyển sang slug đó, tải bằng ngôn ngữ mới', async () => {
      await open('/categories/lap-trinh');
      respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
      respondPosts('lap-trinh', 1, [card('a')], 1);

      await changeLanguage('en');

      expect(TestBed.inject(Router).url).toBe('/categories/programming');
      const req = backend.expectOne('/api/v1/categories/programming');
      expect(req.request.headers.get('Accept-Language')).toBe('en');
      req.flush(apiOk(detail('programming', 'Programming')));
      respondPosts('programming', 1, [card('b')], 1);
      expect(el('.category-head__title')?.textContent?.trim()).toBe(
        'Programming',
      );
    });

    it('slug giống nhau ở hai ngôn ngữ: tải lại tại chỗ, URL không đổi', async () => {
      const sameSlug = [
        { code: 'vi', slug: 'review' },
        { code: 'en', slug: 'review' },
      ];
      await open('/categories/review');
      respondDetail('review', apiOk(detail('review', 'Đánh giá', sameSlug)));
      respondPosts('review', 1, [card('a')], 1);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

      await changeLanguage('en');

      expect(navigate).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/categories/review');
      const req = backend.expectOne('/api/v1/categories/review');
      expect(req.request.headers.get('Accept-Language')).toBe('en');
      req.flush(apiOk(detail('review', 'Reviews', sameSlug)));
      const posts = postsRequest('review', 1);
      expect(posts.request.headers.get('Accept-Language')).toBe('en');
      posts.flush(apiOk([card('en-post')], meta(1, 1)));
      harness.detectChanges();
      expect(el('.category-head__title')?.textContent?.trim()).toBe('Reviews');
      expect(TestBed.inject(Title).getTitle()).toContain('Reviews');
    });

    it('không có ở ngôn ngữ mới: về trang chủ', async () => {
      await open('/categories/lap-trinh');
      respondDetail(
        'lap-trinh',
        apiOk(
          detail('lap-trinh', 'Lập trình', [{ code: 'vi', slug: 'lap-trinh' }]),
        ),
      );
      respondPosts('lap-trinh', 1, [card('a')], 1);

      await changeLanguage('en');

      expect(TestBed.inject(Router).url).toBe('/');
    });
  });
});
