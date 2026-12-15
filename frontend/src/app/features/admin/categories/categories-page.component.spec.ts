import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Observable, lastValueFrom } from 'rxjs';
import { LanguageService } from '../../../core/i18n/language.service';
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
import { AdminCategory } from './admin-categories.models';
import { CategoriesPageComponent } from './categories-page.component';

const vi_ = { code: 'vi', name: 'Tiếng Việt', isDefault: true };
const en_ = { code: 'en', name: 'English', isDefault: false };

const programming: AdminCategory = {
  id: 1,
  translations: [
    { code: 'vi', name: 'Lập trình', slug: 'lap-trinh' },
    { code: 'en', name: 'Programming', slug: 'programming' },
  ],
  postCount: 6,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};
/** Chỉ có tên tiếng Việt: ô tiếng Anh hiện "Chưa có, dùng: Đời sống" */
const life: AdminCategory = {
  ...programming,
  id: 2,
  translations: [{ code: 'vi', name: 'Đời sống', slug: 'doi-song' }],
  postCount: 0,
};

const meta = (page: number, total: number, limit = 10) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

describe('CategoriesPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;
  const openModal = vi.fn();
  let confirmed = true;
  const confirmOpen = vi.fn(async (options: ConfirmOptions) => {
    if (!confirmed) return false;
    await lastValueFrom((options.action as () => Observable<unknown>)(), {
      defaultValue: undefined,
    });
    return true;
  });

  beforeEach(async () => {
    openModal.mockReset();
    confirmOpen.mockClear();
    confirmed = true;
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([
          { path: 'admin/categories', component: CategoriesPageComponent },
        ]),
        { provide: ConfirmService, useValue: { open: confirmOpen } },
        { provide: NgbModal, useValue: { open: openModal } },
        {
          provide: LanguageService,
          useValue: {
            languages: signal([vi_, en_]),
            defaultLanguage: signal(vi_),
            current: signal('en'),
          },
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(root().querySelectorAll('tbody tr'));
  const page = () =>
    harness.routeDebugElement!.componentInstance as CategoriesPageComponent;

  function expectList(params = ''): TestRequest {
    return backend.expectOne(
      (r) =>
        r.url === '/api/v1/admin/categories' && r.params.toString() === params,
    );
  }

  async function open(
    url: string,
    items: AdminCategory[],
    list: { params?: string; total?: number; page?: number } = {},
  ): Promise<void> {
    await harness.navigateByUrl(url);
    expectList(list.params).flush(
      apiOk(items, meta(list.page ?? 1, list.total ?? items.length)),
    );
    harness.detectChanges();
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('đang tải: skeleton 5 dòng và câu "Đang tải" cho trình đọc màn hình', async () => {
    await harness.navigateByUrl('/admin/categories');

    expect(root().querySelectorAll('tbody.placeholder-glow tr')).toHaveLength(
      5,
    );
    expect(root().querySelector('[role="status"]')).not.toBeNull();
    expectList().flush(apiOk([], meta(1, 0)));
  });

  it('mỗi ngôn ngữ đang hoạt động một cột, mặc định đứng đầu; có tên thì hiện tên và slug', async () => {
    await open('/admin/categories', [programming]);

    const headers = Array.from(root().querySelectorAll('thead th')).map(
      (th) => th.textContent?.trim() ?? '',
    );
    expect(headers[0]).toContain('Tiếng Việt');
    expect(headers[0]).toContain('admin.categories.default_suffix');
    expect(headers[1]).toBe('English');
    expect(rows()[0].querySelectorAll('.category-table__name')).toHaveLength(2);
    expect(rows()[0].textContent).toContain('lap-trinh');
    expect(
      rows()[0].querySelector('.category-table__count')?.textContent,
    ).toContain('6');
  });

  it('ngôn ngữ chưa có tên: hiện "Chưa có, dùng:" kèm tên ngôn ngữ mặc định', async () => {
    await open('/admin/categories', [life]);

    const fallback = rows()[0].querySelector('.category-table__fallback');
    expect(fallback?.textContent).toContain('admin.categories.fallback');
    expect(fallback?.textContent).toContain('Đời sống');
  });

  it('chưa có danh mục nào: empty-state có nút "Thêm danh mục đầu tiên"', async () => {
    await open('/admin/categories', []);

    expect(root().querySelector('table')).toBeNull();
    expect(root().querySelector('.empty-state')?.textContent).toContain(
      'admin.categories.empty_title',
    );
    expect(
      root().querySelector('.empty-state .btn-primary')?.textContent,
    ).toContain('admin.categories.add_first');
  });

  it('tìm không ra: empty-state riêng, nút xóa tìm kiếm bỏ q khỏi URL', async () => {
    await open('/admin/categories?q=zzz', [], { params: 'q=zzz' });

    expect(root().querySelector('.empty-state')?.textContent).toContain(
      'admin.categories.empty_filtered_title',
    );
    root().querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
    await settle();
    expectList().flush(apiOk([programming], meta(1, 1)));
    harness.detectChanges();

    expect(rows()).toHaveLength(1);
  });

  it('Enter trong ô tìm: ghi q lên URL, về trang 1 và gọi lại API', async () => {
    await open('/admin/categories?page=2', [programming], {
      params: 'page=2',
      total: 11,
      page: 2,
    });

    page().onSearchInput('du lịch');
    page().onSearchSubmit(new Event('submit'));
    await settle();

    const req = expectList('q=du%20l%E1%BB%8Bch');
    req.flush(apiOk([programming], meta(1, 1)));
    expect(TestBed.inject(Router).url).toBe(
      '/admin/categories?q=du%20l%E1%BB%8Bch',
    );
  });

  it('URL có page vượt quá trang cuối: về trang cuối', async () => {
    await harness.navigateByUrl('/admin/categories?page=5');
    expectList('page=5').flush(apiOk([], meta(5, 11)));
    await settle();

    expectList('page=2').flush(apiOk([programming], meta(2, 11)));
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/admin/categories?page=2');
    expect(rows()).toHaveLength(1);
  });

  it('lỗi tải (5xx): không hiện bảng và không hiện "chưa có danh mục"', async () => {
    await harness.navigateByUrl('/admin/categories');
    expectList().flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Server Error',
    });
    harness.detectChanges();

    expect(root().querySelector('table')).toBeNull();
    expect(root().querySelector('.empty-state')).toBeNull();
  });

  it('đổi trang mà tải lỗi: bỏ danh sách và phân trang cũ', async () => {
    await open('/admin/categories', [programming], { total: 11 });

    await harness.navigateByUrl('/admin/categories?page=2');
    expectList('page=2').flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Server Error',
    });
    harness.detectChanges();

    expect(root().querySelector('table')).toBeNull();
    expect(root().querySelector('app-pagination nav')).toBeNull();
  });

  it('xóa danh mục còn bài: mở hộp "không thể xóa", không gọi API xóa', async () => {
    const set = vi.fn();
    openModal.mockReturnValue({
      componentInstance: { category: { set } },
      result: Promise.resolve(),
    });
    await open('/admin/categories', [programming]);

    await page().remove(programming);

    expect(set).toHaveBeenCalledWith({ name: 'Lập trình', postCount: 6 });
    expect(confirmOpen).not.toHaveBeenCalled();
  });

  it('xóa danh mục không còn bài: xác nhận, DELETE, toast rồi tải lại trang hiện tại', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    await open('/admin/categories', [programming, life]);

    const done = page().remove(life);
    await Promise.resolve();
    backend.expectOne('/api/v1/admin/categories/2').flush(apiOk(null));
    await done;
    expectList().flush(apiOk([programming], meta(1, 1)));
    await settle();

    expect(confirmOpen.mock.calls[0][0].subject).toBe('Đời sống');
    expect(success).toHaveBeenCalledWith('admin.categories.delete_success', {
      name: 'Đời sống',
    });
    expect(rows()).toHaveLength(1);
  });

  it('bấm Hủy ở hộp xác nhận: không xóa, không tải lại', async () => {
    confirmed = false;
    await open('/admin/categories', [life]);

    await page().remove(life);

    backend.expectNone('/api/v1/admin/categories/2');
  });

  it('xóa dòng cuối của trang cuối: lùi một trang', async () => {
    await open('/admin/categories?page=2', [life], {
      params: 'page=2',
      total: 11,
      page: 2,
    });

    const done = page().remove(life);
    await Promise.resolve();
    backend.expectOne('/api/v1/admin/categories/2').flush(apiOk(null));
    await done;
    expectList('page=2').flush(apiOk([], meta(2, 10)));
    await settle();
    expectList().flush(apiOk([programming], meta(1, 10)));
    await settle();

    expect(TestBed.inject(Router).url).toBe('/admin/categories');
  });

  it('"Xem trên blog": slug ở ngôn ngữ đang chọn (en), thiếu thì dùng slug ngôn ngữ mặc định', async () => {
    await open('/admin/categories', [programming, life]);

    expect(page().blogSlug(programming)).toBe('programming');
    expect(page().blogSlug(life)).toBe('doi-song');
  });

  it('thêm, sửa xong: toast và tải lại danh sách', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    const instance = { open: vi.fn() };
    openModal.mockReturnValue({
      componentInstance: instance,
      result: Promise.resolve(programming),
    });
    await open('/admin/categories', [life]);

    page().openCreate();
    await settle();
    expectList().flush(apiOk([programming, life], meta(1, 2)));
    await settle();

    expect(instance.open).toHaveBeenCalledWith(null);
    expect(success).toHaveBeenCalledWith('admin.categories.create_success', {
      name: 'Lập trình',
    });
    expect(rows()).toHaveLength(2);
  });
});
