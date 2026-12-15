import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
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
import { SearchPageComponent } from './search-page.component';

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

const meta = (page: number, total: number) => ({
  page,
  limit: 10,
  total,
  totalPages: Math.ceil(total / 10),
});

describe('SearchPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([{ path: 'search', component: SearchPageComponent }]),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Sidebar giống trang chủ, đã test ở đó: trả rỗng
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

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) =>
    root().querySelector<T>(selector);
  const input = () => el<HTMLInputElement>('#searchQuery')!;
  const text = (selector: string) =>
    el(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  async function settle(): Promise<void> {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function open(params: Record<string, string>): Promise<void> {
    await harness.navigateByUrl(`/search?${new URLSearchParams(params)}`);
    harness.detectChanges();
  }

  async function submit(value: string): Promise<void> {
    input().value = value;
    el('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  function searchRequest(q: string, page = 1) {
    return backend.expectOne(
      (req) =>
        req.url === '/api/v1/search' &&
        req.params.get('q') === q &&
        req.params.get('page') === String(page),
    );
  }

  function respond(q: string, page: number, items: PostCard[], total: number) {
    searchRequest(q, page).flush(apiOk(items, meta(page, total)));
    harness.detectChanges();
  }

  function expectNoSearch(): void {
    backend.expectNone((req) => req.url === '/api/v1/search');
  }

  it('đang tải: hiện từ khóa, skeleton; xong: số kết quả, thẻ bài, phân trang', async () => {
    await open({ q: ' lập trình ' });

    expect(text('h1')).toContain('lập trình');
    expect(input().value).toBe('lập trình');
    expect(el('app-post-card-skeleton')).not.toBeNull();

    const items = Array.from({ length: 10 }, (_, i) => card(`bai-${i}`));
    respond('lập trình', 1, items, 12);

    expect(el('app-post-card-skeleton')).toBeNull();
    expect(text('.search-head .text-meta')).toMatch(/^12 /);
    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(10);
    expect(text('.pagination-bar')).toContain('1–10 / 12');
  });

  it('không có kết quả: trạng thái rỗng có gợi ý, không hiện số kết quả', async () => {
    await open({ q: 'kubernetes' });
    respond('kubernetes', 1, [], 0);

    expect(root().querySelectorAll('.empty-state .search-tips li').length).toBe(
      3,
    );
    expect(el('.search-head .text-meta')).toBeNull();
  });

  it.each([
    ['rỗng', ''],
    ['chỉ có khoảng trắng', '   '],
    ['1 ký tự', ' a '],
    ['1 emoji (2 đơn vị UTF-16)', '😀'],
    ['1 chữ có dấu kiểu tổ hợp', 'ậ'.normalize('NFD')],
    ['101 ký tự', 'a'.repeat(101)],
  ])('từ khóa %s: báo lỗi dưới ô, không gọi API', async (_, q) => {
    await open({ q });

    expectNoSearch();
    expect(input().classList).toContain('is-invalid');
    expect(el('#searchQueryErrorText')).not.toBeNull();
    expect(el('.empty-state')).toBeNull();
  });

  it.each([2, 100])('từ khóa %i ký tự: hợp lệ', async (length) => {
    const q = 'a'.repeat(length);
    await open({ q });
    respond(q, 1, [card('a')], 1);

    expect(el('.invalid-feedback')).toBeNull();
  });

  it('/search không có ?q=: chỉ hiện ô nhập, không báo lỗi', async () => {
    await open({});

    expectNoSearch();
    expect(el('.invalid-feedback')).toBeNull();
    expect(el('.empty-state')).toBeNull();
  });

  it('tìm từ khóa mới khi đang ở trang 2: về trang 1, chỉ gọi API một lần', async () => {
    await open({ q: 'angular', page: '2' });
    respond('angular', 2, [card('a')], 11);

    await submit('  docker ');

    expect(TestBed.inject(Router).url).toBe('/search?q=docker');
    respond('docker', 1, [card('b')], 1);
    expect(text('h1')).toContain('docker');
  });

  it('gửi từ khóa sai khi đang có kết quả: bỏ kết quả cũ, hủy request đang chờ', async () => {
    await open({ q: 'angular' });
    const pending = searchRequest('angular');

    await submit('a');

    expect(pending.cancelled).toBe(true);
    expectNoSearch();
    expect(el('.invalid-feedback')).not.toBeNull();
    expect(el('app-post-card-skeleton')).toBeNull();
  });

  it('?page= vượt trang cuối: về trang cuối, giữ ?q=', async () => {
    await open({ q: 'angular', page: '9' });
    respond('angular', 9, [], 25);
    await settle();

    expect(TestBed.inject(Router).url).toBe('/search?q=angular&page=3');
    respond('angular', 3, [card('cuoi')], 25);
    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(1);
  });

  it('đổi ngôn ngữ: tìm lại cùng từ khóa ở ngôn ngữ mới', async () => {
    await open({ q: 'angular' });
    respond('angular', 1, [card('a')], 1);

    await TestBed.inject(LanguageService).use('en');
    await settle();

    const req = searchRequest('angular');
    expect(req.request.headers.get('Accept-Language')).toBe('en');
    req.flush(apiOk([], meta(1, 0)));
    harness.detectChanges();
    expect(el('.empty-state')).not.toBeNull();
  });

  it('lỗi 4xx: một toast, không hiện trạng thái rỗng; gửi lại cùng từ khóa thì tìm lại', async () => {
    await open({ q: 'angular' });
    searchRequest('angular').flush(apiFail('TOO_MANY_REQUESTS'), {
      status: 429,
      statusText: 'Too Many Requests',
    });
    harness.detectChanges();

    expect(el('.empty-state')).toBeNull();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map((toast) => toast.key),
    ).toEqual(['error.too_many_requests']);

    await submit('angular');
    respond('angular', 1, [card('a')], 1);
    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(1);
  });

  it('lỗi 5xx: chỉ một toast (của errorInterceptor)', async () => {
    await open({ q: 'angular' });
    searchRequest('angular').flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Internal Server Error',
    });
    harness.detectChanges();

    expect(el('.empty-state')).toBeNull();
    expect(TestBed.inject(ToastService).toasts().length).toBe(1);
  });
});
