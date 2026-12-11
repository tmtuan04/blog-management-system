import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LanguageService } from '../../core/i18n/language.service';
import { PostCard } from '../../core/models/post-card.model';
import { registerAppLocales } from '../../core/i18n/locale';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { ToastService } from '../../shared/components/toast/toast.service';
import { HomePageComponent, pageFromParam } from './home-page.component';
import { PublicCategory } from './home.models';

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

const category: PublicCategory = {
  id: 1,
  name: 'Lập trình',
  slug: 'lap-trinh',
  postCount: 3,
};

const meta = (page: number, total: number) => ({
  page,
  limit: 10,
  total,
  totalPages: Math.ceil(total / 10),
});

describe('pageFromParam', () => {
  it('số nguyên dương thì giữ, còn lại về trang 1', () => {
    expect(pageFromParam('3')).toBe(3);
    expect(pageFromParam(null)).toBe(1);
    expect(pageFromParam('0')).toBe(1);
    expect(pageFromParam('-2')).toBe(1);
    expect(pageFromParam('abc')).toBe(1);
    expect(pageFromParam('1.5')).toBe(1);
  });

  it('không nhận dạng số khác của Number(): mũ, hex, khoảng trắng, số 0 đầu, vượt số nguyên an toàn', () => {
    expect(pageFromParam('1e3')).toBe(1);
    expect(pageFromParam('0x10')).toBe(1);
    expect(pageFromParam(' 5 ')).toBe(1);
    expect(pageFromParam('')).toBe(1);
    expect(pageFromParam('007')).toBe(1);
    expect(pageFromParam('99999999999999999999')).toBe(1);
  });
});

describe('HomePageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([{ path: '', component: HomePageComponent }]),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Sidebar: test không kiểm tra thì trả rỗng ở đây
    backend
      .match(
        (req) =>
          req.url === '/api/v1/posts/popular' ||
          req.url === '/api/v1/categories',
      )
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(apiOk([])));
    backend.verify();
    localStorage.removeItem('lang'); // language.use() ghi lại
  });

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  async function open(url = '/'): Promise<void> {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  function postsRequest(page: number) {
    return backend.expectOne(
      (req) =>
        req.url === '/api/v1/posts' && req.params.get('page') === String(page),
    );
  }

  /** Đổi ngôn ngữ như bộ chọn trên header, rồi chạy phần theo dõi `language.current` */
  async function changeLanguage(code: string): Promise<void> {
    await TestBed.inject(LanguageService).use(code);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  /** Trả danh sách bài của trang `page` */
  function respondPosts(page: number, items: PostCard[], total: number): void {
    postsRequest(page).flush(apiOk(items, meta(page, total)));
    harness.detectChanges();
  }

  it('đang tải: hiện skeleton', async () => {
    await open();

    expect(root().querySelector('app-post-card-skeleton')).not.toBeNull();

    respondPosts(1, [card('a')], 1);
    expect(root().querySelector('app-post-card-skeleton')).toBeNull();
  });

  it('tải xong: hiện thẻ bài và thanh phân trang', async () => {
    await open();
    const items = Array.from({ length: 10 }, (_, i) => card(`bai-${i}`));
    respondPosts(1, items, 25);

    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(10);
    expect(root().querySelector('.pagination-bar')?.textContent).toContain(
      '1–10 / 25',
    );
  });

  it('không có bài ở ngôn ngữ này: hiện trạng thái rỗng', async () => {
    await open();
    respondPosts(1, [], 0);

    expect(root().querySelector('.empty-state')).not.toBeNull();
    expect(root().querySelector('.pagination-bar')).toBeNull();
  });

  it('?page=2 trên URL: tải trang 2', async () => {
    await open('/?page=2');
    respondPosts(2, [card('x')], 11);

    expect(root().querySelector('.pagination-bar')?.textContent).toContain(
      '11–11 / 11',
    );
  });

  it('?page= vượt trang cuối: chuyển về trang cuối, thay URL', async () => {
    await open('/?page=9');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    respondPosts(9, [], 25);
    await harness.fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ replaceUrl: true }),
    );
    expect(TestBed.inject(Router).url).toBe('/?page=3');
    respondPosts(3, [card('cuoi')], 25);
    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(1);
  });

  it('trang trong khoảng mà rỗng (total cũ): hiện trạng thái rỗng, không chuyển trang', async () => {
    await open('/?page=3');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    respondPosts(3, [], 25);
    await harness.fixture.whenStable();

    expect(navigate).not.toHaveBeenCalled();
    expect(root().querySelector('app-post-card-skeleton')).toBeNull();
    expect(root().querySelector('.empty-state')).not.toBeNull();
  });

  it('lỗi 4xx (429): hiện toast error.<code>, không hiện trạng thái rỗng', async () => {
    await open();
    postsRequest(1).flush(apiFail('TOO_MANY_REQUESTS'), {
      status: 429,
      statusText: 'Too Many Requests',
    });
    harness.detectChanges();

    expect(root().querySelector('app-post-card-skeleton')).toBeNull();
    expect(root().querySelector('.empty-state')).toBeNull();
    expect(root().querySelector('.pagination-bar')).toBeNull();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map((toast) => toast.key),
    ).toEqual(['error.too_many_requests']);
  });

  it('lỗi 5xx: chỉ một toast (của errorInterceptor), không hiện trạng thái rỗng', async () => {
    await open();
    postsRequest(1).flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Internal Server Error',
    });
    harness.detectChanges();

    expect(root().querySelector('app-post-card-skeleton')).toBeNull();
    expect(root().querySelector('.empty-state')).toBeNull();
    expect(TestBed.inject(ToastService).toasts().length).toBe(1);
  });

  it('đổi query param khác ?page=: không tải lại danh sách', async () => {
    await open();
    respondPosts(1, [card('a')], 1);

    await harness.navigateByUrl('/?utm_source=mail');
    harness.detectChanges();

    backend.expectNone((req) => req.url === '/api/v1/posts');
    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(1);
  });

  it('đổi ngôn ngữ: tải lại danh sách bằng ngôn ngữ mới, xóa ngay danh mục cũ', async () => {
    await open();
    respondPosts(1, [card('a')], 1);
    backend.expectOne('/api/v1/categories').flush(apiOk([category]));
    harness.detectChanges();
    expect(root().querySelectorAll('main .category-chip').length).toBe(2);

    await changeLanguage('en');

    // Danh mục của ngôn ngữ cũ không còn trong lúc chờ (slug cũ dẫn sai trang)
    expect(root().querySelectorAll('main .category-chip').length).toBe(1);
    expect(root().querySelector('app-post-card-skeleton')).not.toBeNull();
    const req = postsRequest(1);
    expect(req.request.headers.get('Accept-Language')).toBe('en');
    req.flush(apiOk([card('en-post')], meta(1, 1)));
    harness.detectChanges();
    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(1);
  });

  it('sidebar: "Đọc nhiều nhất" và danh mục có số bài', async () => {
    await open();
    respondPosts(1, [card('a')], 1);
    backend
      .expectOne('/api/v1/posts/popular?limit=5')
      .flush(apiOk([card('hot')]));
    backend.expectOne('/api/v1/categories').flush(apiOk([category]));
    harness.detectChanges();

    expect(
      root().querySelectorAll('.site-body__aside app-post-card').length,
    ).toBe(1);
    // Chip trên đầu: "Tất cả" + 1 danh mục
    expect(root().querySelectorAll('main .category-chip').length).toBe(2);
    expect(
      root().querySelector('.category-chips--wrap .category-chip')?.textContent,
    ).toContain('3');
  });
});
