import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NgbModal, NgbModalOptions } from '@ng-bootstrap/ng-bootstrap';
import { Observable, lastValueFrom } from 'rxjs';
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
import { AdminUser } from './admin-users.models';
import { UsersPageComponent } from './users-page.component';

const admin: AdminUser = {
  id: 1,
  fullName: 'Super Admin',
  email: 'admin@blog.local',
  avatar: null,
  role: 'super_admin',
  isActive: true,
  isSelf: true,
  postCount: 0,
  createdAt: '2026-08-01T10:00:00.000Z',
};
const owner: AdminUser = {
  id: 2,
  fullName: 'Nguyễn Văn An',
  email: 'owner1@blog.local',
  avatar: null,
  role: 'blog_owner',
  isActive: true,
  isSelf: false,
  postCount: 12,
  createdAt: '2026-08-10T10:00:00.000Z',
};
const locked: AdminUser = {
  ...owner,
  id: 3,
  fullName: 'Trần Thị Bình',
  email: 'owner2@blog.local',
  isActive: false,
};

const meta = (page: number, total: number, limit = 10) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

describe('UsersPageComponent', () => {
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

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    openModal.mockReset();
    confirmOpen.mockClear();
    confirmed = true;
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([
          { path: 'admin/users', component: UsersPageComponent },
        ]),
        { provide: ConfirmService, useValue: { open: confirmOpen } },
        { provide: NgbModal, useValue: { open: openModal } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(root().querySelectorAll('tbody tr'));
  const page = () =>
    harness.routeDebugElement!.componentInstance as UsersPageComponent;
  const router = () => TestBed.inject(Router);

  function expectList(params = ''): TestRequest {
    return backend.expectOne(
      (r) => r.url === '/api/v1/admin/users' && r.params.toString() === params,
    );
  }

  async function open(
    url: string,
    items: AdminUser[],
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
    await harness.navigateByUrl('/admin/users');

    expect(root().querySelectorAll('tbody.placeholder-glow tr')).toHaveLength(
      5,
    );
    expect(root().querySelector('[role="status"]')).not.toBeNull();
    expectList().flush(apiOk([], meta(1, 0)));
  });

  it('mỗi dòng: tên, email, vai trò, trạng thái; Super Admin có badge đậm, tài khoản khóa có badge đỏ', async () => {
    await open('/admin/users', [admin, owner, locked]);

    expect(rows()).toHaveLength(3);
    expect(rows()[1].textContent).toContain('Nguyễn Văn An');
    expect(rows()[1].textContent).toContain('owner1@blog.local');
    expect(rows()[0].querySelector('.user-table__role--admin')).not.toBeNull();
    expect(rows()[1].querySelector('.user-table__role--admin')).toBeNull();
    expect(rows()[1].querySelector('.status-badge--success')).not.toBeNull();
    expect(rows()[2].querySelector('.status-badge--danger')).not.toBeNull();
  });

  it('cột Số bài: Blog Owner, Super Admin hiện số (cả 0), role user hiện gạch ngang', async () => {
    await open('/admin/users', [
      admin,
      owner,
      { ...owner, id: 4, role: 'user', postCount: 0 },
    ]);

    expect(
      rows().map((row) =>
        row.querySelector('.user-table__count')!.textContent!.trim(),
      ),
    ).toEqual(['0', '12', '–']);
  });

  it('hàng của chính mình: có "(Bạn)", nút thao tác bị khóa, không có menu đổi vai trò', async () => {
    await open('/admin/users', [admin, owner]);

    const self = rows()[0];
    expect(self.querySelector('.user-table__self')).not.toBeNull();
    expect(
      self.querySelector<HTMLButtonElement>('button.icon-btn')!.disabled,
    ).toBe(true);
    expect(self.querySelector('.dropdown')).toBeNull();
    expect(rows()[1].querySelector('.dropdown')).not.toBeNull();
  });

  it('bộ lọc phản ánh URL: ?role=blog_owner&isActive=false được chọn sẵn và gửi lên API', async () => {
    await open('/admin/users?role=blog_owner&isActive=false', [locked], {
      params: 'role=blog_owner&isActive=false',
    });

    expect(
      (root().querySelector('#userRoleFilter') as HTMLSelectElement).value,
    ).toBe('blog_owner');
    expect(
      (root().querySelector('#userStatusFilter') as HTMLSelectElement).value,
    ).toBe('false');
  });

  it('chọn bộ lọc vai trò: ghi role lên URL, về trang 1 và gọi lại API', async () => {
    await open('/admin/users?page=2', [owner], {
      params: 'page=2',
      total: 11,
      page: 2,
    });

    page().onRoleFilter('user');
    await settle();

    expectList('role=user').flush(apiOk([owner], meta(1, 1)));
    expect(router().url).toBe('/admin/users?role=user');
  });

  it('chọn "Đã khóa" ở bộ lọc trạng thái: isActive=false; chọn lại "Tất cả" thì bỏ khỏi URL', async () => {
    await open('/admin/users', [owner]);

    page().onStatusFilter('false');
    await settle();
    expectList('isActive=false').flush(apiOk([locked], meta(1, 1)));
    expect(router().url).toBe('/admin/users?isActive=false');

    page().onStatusFilter('');
    await settle();
    expectList().flush(apiOk([owner], meta(1, 1)));
    expect(router().url).toBe('/admin/users');
  });

  it('gõ vào ô tìm: chờ debounce rồi mới ghi q lên URL', async () => {
    vi.useFakeTimers();
    try {
      await open('/admin/users', [owner]);

      page().onSearchInput('  an ');
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
      expect(router().url).toBe('/admin/users');
      vi.advanceTimersByTime(1);
      // Không dùng settle(): whenStable() không bao giờ xong khi timer là giả
      await vi.runAllTimersAsync();

      expectList('q=an').flush(apiOk([owner], meta(1, 1)));
      expect(router().url).toBe('/admin/users?q=an');
    } finally {
      vi.useRealTimers();
    }
  });

  it('lọc không ra ai: empty-state kèm "Xóa bộ lọc", bấm thì bỏ hết bộ lọc khỏi URL', async () => {
    await open('/admin/users?q=zzz', [], { params: 'q=zzz' });

    expect(root().querySelector('table')).toBeNull();
    expect(root().querySelector('.empty-state')?.textContent).toContain(
      'admin.users.empty_title',
    );
    root().querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
    await settle();
    expectList().flush(apiOk([owner], meta(1, 1)));
    harness.detectChanges();

    expect(rows()).toHaveLength(1);
    expect(router().url).toBe('/admin/users');
  });

  it('URL có page vượt quá trang cuối: về trang cuối', async () => {
    await harness.navigateByUrl('/admin/users?page=5');
    expectList('page=5').flush(apiOk([], meta(5, 11)));
    await settle();

    expectList('page=2').flush(apiOk([owner], meta(2, 11)));
    harness.detectChanges();

    expect(router().url).toBe('/admin/users?page=2');
  });

  it('lỗi tải (5xx): không hiện bảng và không hiện "không tìm thấy"', async () => {
    await harness.navigateByUrl('/admin/users');
    expectList().flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Server Error',
    });
    harness.detectChanges();

    expect(root().querySelector('table')).toBeNull();
    expect(root().querySelector('.empty-state')).toBeNull();
  });

  it('đổi bộ lọc mà tải lỗi: bỏ danh sách và phân trang cũ, tải lại được thì hiện lại', async () => {
    await open('/admin/users', [admin, owner], { total: 11 });
    expect(root().querySelector('app-pagination nav')).not.toBeNull();

    await harness.navigateByUrl('/admin/users?isActive=false');
    expectList('isActive=false').flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Server Error',
    });
    harness.detectChanges();

    expect(root().querySelector('table')).toBeNull();
    expect(root().querySelector('app-pagination nav')).toBeNull();

    await open('/admin/users', [admin, owner]);
    expect(rows()).toHaveLength(2);
  });

  it('lỗi tải 4xx (403): toast theo mã lỗi; 5xx thì component không tự toast', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await harness.navigateByUrl('/admin/users');
    expectList().flush(apiFail('FORBIDDEN'), {
      status: 403,
      statusText: 'Forbidden',
    });
    harness.detectChanges();

    expect(error).toHaveBeenCalledExactlyOnceWith('error.forbidden');
    expect(root().querySelector('.empty-state')).toBeNull();

    error.mockClear();
    await harness.navigateByUrl('/admin/users?page=2');
    expectList('page=2').flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Server Error',
    });
    // Một lần duy nhất, của errorInterceptor
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('đổi vai trò: PATCH /:id/role, toast rồi tải lại', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    await open('/admin/users', [admin, owner]);

    page().changeRole(owner, 'super_admin');
    const req = backend.expectOne('/api/v1/admin/users/2/role');
    expect(req.request.body).toEqual({ role: 'super_admin' });
    req.flush(apiOk({ ...owner, role: 'super_admin' }));
    expect(success).toHaveBeenCalledWith('admin.users.role_success', {
      name: 'Nguyễn Văn An',
    });
    expectList().flush(
      apiOk([admin, { ...owner, role: 'super_admin' }], meta(1, 2)),
    );
  });

  it('đổi sang đúng vai trò hiện tại, hoặc đổi vai trò của chính mình: không gọi API', async () => {
    await open('/admin/users', [admin, owner]);

    page().changeRole(owner, 'blog_owner');
    page().changeRole(admin, 'user');

    backend.expectNone((r) => r.url.includes('/role'));
  });

  it('hạ quyền Super Admin cuối cùng (409 LAST_SUPER_ADMIN): toast lỗi và tải lại danh sách', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    const other = { ...owner, role: 'super_admin' as const };
    await open('/admin/users', [admin, other]);

    page().changeRole(other, 'user');
    backend
      .expectOne('/api/v1/admin/users/2/role')
      .flush(apiFail('LAST_SUPER_ADMIN'), {
        status: 409,
        statusText: 'Conflict',
      });

    expect(error).toHaveBeenCalledWith('error.last_super_admin');
    expectList().flush(apiOk([admin, other], meta(1, 2)));
  });

  it('khóa: hộp xác nhận (tên và email người bị khóa), PATCH isActive=false, toast rồi tải lại', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    await open('/admin/users', [admin, owner]);

    const done = page().lock(owner);
    await Promise.resolve();
    const req = backend.expectOne('/api/v1/admin/users/2/status');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush(apiOk({ ...owner, isActive: false }));
    await done;

    expect(confirmOpen.mock.calls[0][0].subject).toBe(
      'Nguyễn Văn An (owner1@blog.local)',
    );
    expect(confirmOpen.mock.calls[0][0].title).toBe('admin.users.lock_title');
    expect(success).toHaveBeenCalledWith('admin.users.lock_success', {
      name: 'Nguyễn Văn An',
    });
    expectList().flush(
      apiOk([admin, { ...owner, isActive: false }], meta(1, 2)),
    );
  });

  it('bấm Hủy ở hộp xác nhận: không khóa, không tải lại', async () => {
    confirmed = false;
    await open('/admin/users', [admin, owner]);

    await page().lock(owner);

    backend.expectNone('/api/v1/admin/users/2/status');
  });

  it('không khóa được chính mình: không mở hộp xác nhận', async () => {
    await open('/admin/users', [admin]);

    await page().lock(admin);

    expect(confirmOpen).not.toHaveBeenCalled();
  });

  it('mở khóa: PATCH isActive=true ngay, không hỏi xác nhận', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    await open('/admin/users', [admin, locked]);

    page().unlock(locked);
    const req = backend.expectOne('/api/v1/admin/users/3/status');
    expect(req.request.body).toEqual({ isActive: true });
    req.flush(apiOk({ ...locked, isActive: true }));

    expect(confirmOpen).not.toHaveBeenCalled();
    expect(success).toHaveBeenCalledWith('admin.users.unlock_success', {
      name: 'Trần Thị Bình',
    });
    expectList().flush(
      apiOk([admin, { ...locked, isActive: true }], meta(1, 2)),
    );
  });

  it('tạo tài khoản xong: toast và tải lại danh sách', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    openModal.mockReturnValue({
      result: Promise.resolve({ ...owner, id: 9, fullName: 'Hoàng Long' }),
    });
    await open('/admin/users', [admin]);

    page().openCreate();
    await settle();
    expectList().flush(apiOk([admin, owner], meta(1, 2)));
    await settle();

    expect(success).toHaveBeenCalledWith('admin.users.create_success', {
      name: 'Hoàng Long',
    });
    expect(rows()).toHaveLength(2);
  });

  it('modal tạo đang gửi: không cho đóng bằng Esc hay bấm ra ngoài', async () => {
    const saving = signal(false);
    openModal.mockReturnValue({
      componentInstance: { saving },
      result: new Promise(() => undefined),
    });
    await open('/admin/users', [admin]);

    page().openCreate();
    const { beforeDismiss } = openModal.mock.calls[0][1] as NgbModalOptions;

    expect(beforeDismiss!()).toBe(true);
    saving.set(true);
    expect(beforeDismiss!()).toBe(false);
  });

  it('đóng modal tạo mà không lưu: không toast, không tải lại', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    openModal.mockReturnValue({ result: Promise.reject(new Error('dismiss')) });
    await open('/admin/users', [admin]);

    page().openCreate();
    await settle();

    expect(success).not.toHaveBeenCalled();
  });
});
