import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, lastValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { AuthUser } from '../../../core/models/auth-user.model';
import { registerAppLocales } from '../../../core/i18n/locale';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import {
  ConfirmOptions,
  ConfirmService,
} from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { SEARCH_DEBOUNCE_MS } from '../admin-search';
import { AdminPostsPageComponent } from './admin-posts-page.component';
import { AdminPostListItem, PostStatusCounts } from './admin-posts.models';

const post = (id: number, overrides: Partial<AdminPostListItem> = {}) =>
  ({
    id,
    title: `Bài viết ${id}`,
    languageCode: 'vi',
    author: { id: 1, fullName: 'Nguyễn Văn An' },
    category: { id: 5, name: 'Du lịch' },
    thumbnail: null,
    translations: [
      { code: 'vi', status: 'published', slug: `bai-viet-${id}` },
      { code: 'en', status: 'draft', slug: `post-${id}` },
    ],
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }) satisfies AdminPostListItem;

const meta = (page: number, total: number, limit = 10) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

const counts: PostStatusCounts = {
  all: 12,
  draft: 3,
  published: 8,
  archived: 1,
};

describe('AdminPostsPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;
  let router: Router;
  /** Hộp xác nhận giả: `confirmed = true` thì chạy `action` thật rồi trả true (như bấm Xóa), false là bấm Hủy */
  let confirmed: boolean;
  const confirmOpen = vi.fn(async (options: ConfirmOptions) => {
    if (!confirmed) return false;
    const action = options.action as () => Observable<unknown>;
    await lastValueFrom(action(), { defaultValue: undefined });
    return true;
  });

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([
          { path: 'admin/posts', component: AdminPostsPageComponent },
        ]),
        { provide: ConfirmService, useValue: { open: confirmOpen } },
      ],
    });
    confirmed = true;
    confirmOpen.mockClear();
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Danh mục (ô lọc) tải một lần khi mở màn, không phải test nào cũng cần kiểm tra
    backend.match('/api/v1/categories').forEach((req) => req.flush(apiOk([])));
    backend.verify();
  });

  function el<T extends HTMLElement = HTMLElement>(selector: string): T | null {
    return (harness.fixture.nativeElement as HTMLElement).querySelector<T>(
      selector,
    );
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(
      (harness.fixture.nativeElement as HTMLElement).querySelectorAll(selector),
    );
  }

  function expectList(params = ''): TestRequest {
    return backend.expectOne(
      (r) => r.url === '/api/v1/admin/posts' && r.params.toString() === params,
    );
  }

  function expectCounts(params = ''): TestRequest {
    return backend.expectOne(
      (r) =>
        r.url === '/api/v1/admin/posts/counts' &&
        r.params.toString() === params,
    );
  }

  /** Mở URL rồi trả danh sách + số đếm (số đếm dùng query của bộ lọc, không có status, page) */
  async function open(
    url: string,
    list: { params?: string; items: AdminPostListItem[]; total?: number },
    countParams = '',
  ): Promise<void> {
    await harness.navigateByUrl(url);
    const page = Number(
      new URLSearchParams(list.params ?? '').get('page') ?? 1,
    );
    expectList(list.params).flush(
      apiOk(list.items, meta(page, list.total ?? list.items.length)),
    );
    expectCounts(countParams).flush(apiOk(counts));
    harness.detectChanges();
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  describe('bảng và trạng thái', () => {
    it('đang tải: skeleton 5 dòng, câu "Đang tải" cho trình đọc màn hình, chưa có số đếm', async () => {
      await harness.navigateByUrl('/admin/posts');

      expect(all('tbody.placeholder-glow tr')).toHaveLength(5);
      expect(el('[role="status"]')).not.toBeNull();
      expect(el('.empty-state')).toBeNull();
      expect(el('.page-tabs__count')).toBeNull();

      expectList().flush(apiOk([], meta(1, 0)));
      expectCounts().flush(apiOk(counts));
    });

    it('có dữ liệu: một dòng mỗi bài, badge theo trạng thái, link sửa bài', async () => {
      await open('/admin/posts', {
        items: [
          post(2, { thumbnail: 'uploads/images/a.jpg' }),
          post(1, {
            translations: [{ code: 'vi', status: 'archived', slug: 'b' }],
          }),
        ],
      });

      const rows = all('tbody:not(.placeholder-glow) tr');
      expect(rows).toHaveLength(2);
      expect(el('[role="status"]')).toBeNull();

      const title = rows[0].querySelector('.post-table__title');
      expect(title?.textContent?.trim()).toBe('Bài viết 2');
      expect(title?.getAttribute('href')).toBe('/admin/posts/2/edit');
      expect(rows[0].querySelector('img.post-table__image')).not.toBeNull();
      expect(rows[1].querySelector('.post-table__no-image')).not.toBeNull();

      const badges = rows[0].querySelectorAll('.status-badge');
      expect(badges[0].classList).toContain('status-badge--success');
      expect(badges[0].querySelector('.status-badge__code')?.textContent).toBe(
        'VI',
      );
      expect(badges[1].classList).toContain('status-badge--warning');
      expect(rows[1].querySelector('.status-badge')?.classList).toContain(
        'status-badge--muted',
      );
    });

    it('"Xem trên blog": slug của bản dịch ở ngôn ngữ đang chọn, chỉ khi đã đăng', async () => {
      await open('/admin/posts', {
        items: [
          post(1),
          post(2, {
            translations: [{ code: 'vi', status: 'draft', slug: 'nhap' }],
          }),
        ],
      });

      const rows = all('tbody:not(.placeholder-glow) tr');
      // Ngôn ngữ mặc định khi test là vi: bản vi của bài 1 đã đăng
      const view = rows[0].querySelector('a[target="_blank"]');
      expect(view?.getAttribute('href')).toBe('/posts/bai-viet-1');
      expect(view?.getAttribute('rel')).toBe('noopener');
      expect(rows[1].querySelector('a[target="_blank"]')).toBeNull();
    });

    it('không có bài: empty-state có nút viết bài đầu tiên, không có bảng', async () => {
      await open('/admin/posts', { items: [] });

      expect(el('table')).toBeNull();
      expect(el('.empty-state__title')?.textContent?.trim()).toBe(
        'admin.posts.empty_title',
      );
      expect(el('.empty-state a.btn')?.getAttribute('href')).toBe(
        '/admin/posts/new',
      );
    });

    it('lọc không ra bài: empty-state "không khớp", nút Xóa bộ lọc bỏ hết tham số', async () => {
      await open(
        '/admin/posts?status=draft&q=abc',
        { params: 'status=draft&q=abc', items: [] },
        'q=abc',
      );

      expect(el('.empty-state__title')?.textContent?.trim()).toBe(
        'admin.posts.empty_filtered_title',
      );
      el<HTMLButtonElement>('.empty-state button')?.click();
      await settle();

      expect(router.url).toBe('/admin/posts');
      expectList().flush(apiOk([post(1)], meta(1, 1)));
      expectCounts().flush(apiOk(counts));
    });

    it('lỗi 5xx: không hiện bảng, không báo "chưa có bài" (toast do interceptor)', async () => {
      await harness.navigateByUrl('/admin/posts');
      expectList().flush(apiFail('INTERNAL_ERROR'), {
        status: 500,
        statusText: 'Server Error',
      });
      expectCounts().flush(apiOk(counts));
      harness.detectChanges();

      expect(el('table')).toBeNull();
      expect(el('.empty-state')).toBeNull();
    });

    it('đổi trang mà tải lỗi: bỏ danh sách và phân trang cũ', async () => {
      await open('/admin/posts', { items: [post(1)], total: 11 });

      await harness.navigateByUrl('/admin/posts?page=2');
      expectList('page=2').flush(apiFail('INTERNAL_ERROR'), {
        status: 500,
        statusText: 'Server Error',
      });
      harness.detectChanges();

      expect(el('table')).toBeNull();
      expect(el('app-pagination nav')).toBeNull();
    });
  });

  describe('phân trang', () => {
    it('đọc page từ query string, đổi trang thì tải lại danh sách nhưng không tải lại số đếm', async () => {
      await open('/admin/posts?page=2', {
        params: 'page=2',
        items: [post(11)],
        total: 11,
      });

      await harness.navigateByUrl('/admin/posts');
      expectList().flush(apiOk([post(1)], meta(1, 11)));
      harness.detectChanges();

      expect(el('.post-table__title')?.textContent?.trim()).toBe('Bài viết 1');
    });

    it('trang vượt quá trang cuối: thay URL bằng trang cuối rồi tải lại', async () => {
      await harness.navigateByUrl('/admin/posts?page=9');
      expectList('page=9').flush(apiOk([], meta(9, 15)));
      expectCounts().flush(apiOk(counts));
      await settle();

      expect(router.url).toBe('/admin/posts?page=2');
      expectList('page=2').flush(apiOk([post(11)], meta(2, 15)));
      harness.detectChanges();

      expect(el('.empty-state')).toBeNull();
      expect(all('tbody:not(.placeholder-glow) tr')).toHaveLength(1);
    });
  });

  describe('tab trạng thái', () => {
    it('hiện số đếm, tab đang chọn theo URL, link giữ bộ lọc và bỏ page', async () => {
      await open(
        '/admin/posts?status=draft&q=abc&page=2',
        { params: 'status=draft&q=abc&page=2', items: [post(1)], total: 11 },
        'q=abc',
      );

      const tabs = all('.page-tabs__link');
      expect(
        tabs.map((t) => t.querySelector('.page-tabs__count')?.textContent),
      ).toEqual(['12', '3', '8', '1']);
      expect(tabs[1].classList).toContain('is-active');
      expect(tabs[1].getAttribute('aria-current')).toBe('page');
      expect(tabs[0].classList).not.toContain('is-active');

      expect(tabs[0].getAttribute('href')).toBe('/admin/posts?q=abc');
      expect(tabs[2].getAttribute('href')).toBe(
        '/admin/posts?status=published&q=abc',
      );
    });

    it('bấm tab: tải lại danh sách, không tải lại số đếm', async () => {
      await open('/admin/posts', { items: [post(1)] });

      all('.page-tabs__link')[3].click();
      await settle();

      expect(router.url).toBe('/admin/posts?status=archived');
      expectList('status=archived').flush(apiOk([], meta(1, 0)));
      // afterEach: backend.verify() báo lỗi nếu có request counts thừa
    });
  });

  describe('bộ lọc', () => {
    it('chọn danh mục: ghi categoryId lên URL, về trang 1, tải lại cả số đếm', async () => {
      await harness.navigateByUrl('/admin/posts?page=3');
      backend
        .expectOne('/api/v1/categories')
        .flush(
          apiOk([{ id: 7, name: 'Du lịch', slug: 'du-lich', postCount: 2 }]),
        );
      expectList('page=3').flush(apiOk([post(21)], meta(3, 21)));
      expectCounts().flush(apiOk(counts));
      harness.detectChanges();

      const select = el<HTMLSelectElement>('#postCategory')!;
      expect(
        Array.from(select.options).map((o) => o.textContent?.trim()),
      ).toEqual(['admin.posts.all_categories', 'Du lịch']);
      select.value = '7';
      select.dispatchEvent(new Event('change'));
      await settle();

      expect(router.url).toBe('/admin/posts?categoryId=7');
      expectList('categoryId=7').flush(apiOk([post(1)], meta(1, 1)));
      expectCounts('categoryId=7').flush(apiOk(counts));
      harness.detectChanges();
      expect(el<HTMLSelectElement>('#postCategory')?.value).toBe('7');
    });

    it('ô tìm: debounce 300ms, trim, gõ tiếp trong lúc chờ chỉ gọi một lần', async () => {
      vi.useFakeTimers();
      try {
        await open('/admin/posts', { items: [post(1)] });
        const input = el<HTMLInputElement>('#postSearch')!;

        for (const value of ['d', 'du', ' du lịch ']) {
          input.value = value;
          input.dispatchEvent(new Event('input'));
          vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
        }
        expect(router.url).toBe('/admin/posts');

        vi.advanceTimersByTime(1);
        await vi.runAllTimersAsync();

        expect(router.url).toBe('/admin/posts?q=du%20l%E1%BB%8Bch');
        expectList('q=du%20l%E1%BB%8Bch').flush(apiOk([post(1)], meta(1, 1)));
        expectCounts('q=du%20l%E1%BB%8Bch').flush(apiOk(counts));
        harness.detectChanges();
        // Ô giữ nguyên chữ đang gõ (còn dấu cách) vì đã khớp q trên URL
        expect(input.value).toBe(' du lịch ');
      } finally {
        vi.useRealTimers();
      }
    });

    it('Enter trong ô tìm: áp dụng ngay; Back thì ô tìm theo URL', async () => {
      await open(
        '/admin/posts?q=cu',
        { params: 'q=cu', items: [post(1)] },
        'q=cu',
      );
      const input = el<HTMLInputElement>('#postSearch')!;
      expect(input.value).toBe('cu');

      input.value = 'moi';
      input.dispatchEvent(new Event('input'));
      el<HTMLFormElement>('form[role="search"]')!.dispatchEvent(
        new Event('submit', { cancelable: true }),
      );
      await settle();

      expect(router.url).toBe('/admin/posts?q=moi');
      expectList('q=moi').flush(apiOk([post(1)], meta(1, 1)));
      expectCounts('q=moi').flush(apiOk(counts));

      await harness.navigateByUrl('/admin/posts');
      expectList().flush(apiOk([post(1)], meta(1, 1)));
      expectCounts().flush(apiOk(counts));
      harness.detectChanges();
      expect(input.value).toBe('');
    });
  });

  describe('xóa', () => {
    function deleteButton(row = 0): HTMLButtonElement {
      return all('tbody:not(.placeholder-glow) tr')[row].querySelector(
        'button.text-danger',
      ) as HTMLButtonElement;
    }

    it('hỏi lại với tiêu đề bài; xóa xong thì toast và tải lại trang hiện tại cùng số đếm', async () => {
      const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
      await open('/admin/posts?status=draft&page=2', {
        params: 'status=draft&page=2',
        items: [post(11), post(12)],
        total: 12,
      });

      deleteButton(1).click();
      expect(confirmOpen).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'admin.posts.delete_title',
          message: 'admin.posts.delete_warning',
          subject: 'Bài viết 12',
        }),
      );

      const req = backend.expectOne('/api/v1/admin/posts/12');
      expect(req.request.method).toBe('DELETE');
      req.flush(apiOk(null));
      await settle();

      expect(toast).toHaveBeenCalledWith('admin.posts.delete_success');
      expect(router.url).toBe('/admin/posts?status=draft&page=2');
      expectList('status=draft&page=2').flush(apiOk([post(11)], meta(2, 11)));
      expectCounts().flush(apiOk({ ...counts, all: 11, draft: 2 }));
      harness.detectChanges();

      expect(all('tbody:not(.placeholder-glow) tr')).toHaveLength(1);
      expect(el('.page-tabs__link')?.textContent).toContain('11');
    });

    it('xóa bài cuối của trang cuối: lùi một trang', async () => {
      await open('/admin/posts?page=2', {
        params: 'page=2',
        items: [post(11)],
        total: 11,
      });

      deleteButton().click();
      backend.expectOne('/api/v1/admin/posts/11').flush(apiOk(null));
      await settle();

      expectList('page=2').flush(apiOk([], meta(2, 10)));
      expectCounts().flush(apiOk({ ...counts, all: 10 }));
      await settle();

      expect(router.url).toBe('/admin/posts');
      expectList().flush(apiOk([post(1)], meta(1, 10)));
      harness.detectChanges();
      expect(el('.empty-state')).toBeNull();
    });

    it('bấm Hủy: không gọi API, không tải lại', async () => {
      const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
      confirmed = false;
      await open('/admin/posts', { items: [post(1)] });

      deleteButton().click();
      await settle();

      expect(confirmOpen).toHaveBeenCalled();
      expect(toast).not.toHaveBeenCalled();
      // afterEach: backend.verify() báo lỗi nếu có DELETE hay request tải lại
    });
  });

  describe('Super Admin', () => {
    const user = signal<AuthUser | null>(null);

    beforeEach(() => {
      user.set({
        id: 9,
        fullName: 'Super Admin',
        email: 'admin@blog.local',
        avatar: null,
        role: 'super_admin',
      });
      const auth = TestBed.inject(AuthService);
      Object.assign(auth, { user, isSuperAdmin: signal(true) });
    });

    function flushAuthors(): void {
      backend
        .expectOne('/api/v1/admin/posts/authors')
        .flush(apiOk([{ id: 1, fullName: 'Nguyễn Văn An' }]));
      harness.detectChanges();
    }

    const rows = () => all('tbody:not(.placeholder-glow) tr');

    it('bài của người khác: có tên tác giả, không có link sửa; bài của mình thì sửa được', async () => {
      await open('/admin/posts', {
        items: [
          post(1),
          post(2, { author: { id: 9, fullName: 'Super Admin' } }),
        ],
      });
      flushAuthors();

      expect(el('h1')?.textContent?.trim()).toBe('admin.posts.title_all');
      expect(rows()[0].textContent).toContain('Nguyễn Văn An');
      expect(rows()[0].querySelector('a[href$="/edit"]')).toBeNull();
      expect(rows()[0].querySelector('.bi-archive')).not.toBeNull();
      expect(rows()[1].querySelector('a[href$="/edit"]')).not.toBeNull();
      expect(rows()[1].querySelector('.bi-archive')).toBeNull();
    });

    it('bài đã gỡ: không còn nút "Gỡ bài", vẫn xóa được', async () => {
      await open('/admin/posts', {
        items: [
          post(1, {
            translations: [{ code: 'vi', status: 'archived', slug: 'a' }],
          }),
        ],
      });
      flushAuthors();

      expect(rows()[0].querySelector('.bi-archive')).toBeNull();
      expect(rows()[0].querySelector('.dropdown-divider')).toBeNull();
      expect(rows()[0].querySelector('button.text-danger')).not.toBeNull();
    });

    it('chọn tác giả: ghi authorId lên URL, tải lại cả số đếm', async () => {
      await open('/admin/posts', { items: [post(1)] });
      flushAuthors();

      const select = el<HTMLSelectElement>('#postAuthor')!;
      select.value = '1';
      select.dispatchEvent(new Event('change'));
      await settle();

      expect(router.url).toBe('/admin/posts?authorId=1');
      expectList('authorId=1').flush(apiOk([post(1)], meta(1, 1)));
      expectCounts('authorId=1').flush(apiOk(counts));
    });

    it('gỡ bài: hỏi lại, gọi PATCH archive, toast, tải lại', async () => {
      const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
      await open('/admin/posts', { items: [post(1)] });
      flushAuthors();

      rows()[0]
        .querySelector('.bi-archive')!
        .closest<HTMLButtonElement>('button')!
        .click();
      expect(confirmOpen).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'admin.posts.archive_title',
          subject: 'Bài viết 1',
        }),
      );
      const req = backend.expectOne('/api/v1/admin/posts/1/archive');
      expect(req.request.method).toBe('PATCH');
      req.flush(apiOk(null));
      await settle();

      expect(toast).toHaveBeenCalledWith('admin.posts.archive_success');
      expectList().flush(apiOk([post(1)], meta(1, 1)));
      expectCounts().flush(apiOk(counts));
    });
  });

  it('Blog Owner: không có ô lọc tác giả, không gọi /authors', async () => {
    await open('/admin/posts', { items: [post(1)] });

    expect(el('#postAuthor')).toBeNull();
    expect(el('.post-table__author')).toBeNull();
  });
});
