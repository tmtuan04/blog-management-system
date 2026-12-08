import { HttpTestingController } from '@angular/common/http/testing';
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
import { AdminLanguage } from './admin-languages.models';
import { LanguagesPageComponent } from './languages-page.component';

const vi_: AdminLanguage = {
  id: 1,
  code: 'vi',
  name: 'Tiếng Việt',
  isDefault: true,
  isActive: true,
  postTranslationCount: 14,
};
const en: AdminLanguage = {
  id: 2,
  code: 'en',
  name: 'English',
  isDefault: false,
  isActive: true,
  postTranslationCount: 6,
};
const ja: AdminLanguage = {
  id: 3,
  code: 'ja',
  name: '日本語',
  isDefault: false,
  isActive: false,
  postTranslationCount: 0,
};

describe('LanguagesPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;
  const reload = vi.fn(() => Promise.resolve());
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
    reload.mockClear();
    openModal.mockReset();
    confirmOpen.mockClear();
    confirmed = true;
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([
          { path: 'admin/languages', component: LanguagesPageComponent },
        ]),
        { provide: ConfirmService, useValue: { open: confirmOpen } },
        { provide: NgbModal, useValue: { open: openModal } },
        // `current` cho languageInterceptor (Accept-Language)
        { provide: LanguageService, useValue: { reload, current: () => 'vi' } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(root().querySelectorAll('tbody tr'));

  async function open(items: AdminLanguage[] = [vi_, en, ja]): Promise<void> {
    await harness.navigateByUrl('/admin/languages');
    backend.expectOne('/api/v1/admin/languages').flush(apiOk(items));
    harness.detectChanges();
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('đang tải: skeleton 3 dòng và câu "Đang tải" cho trình đọc màn hình', async () => {
    await harness.navigateByUrl('/admin/languages');

    expect(root().querySelectorAll('tbody.placeholder-glow tr')).toHaveLength(
      3,
    );
    expect(root().querySelector('[role="status"]')).not.toBeNull();
    backend.expectOne('/api/v1/admin/languages').flush(apiOk([vi_]));
  });

  it('hiện mỗi ngôn ngữ một dòng: mã, tên, badge mặc định, số bản dịch', async () => {
    await open();

    expect(rows()).toHaveLength(3);
    expect(rows()[0].textContent).toContain('vi');
    expect(rows()[0].querySelector('.status-badge--success')).not.toBeNull();
    expect(rows()[1].querySelector('.status-badge')).toBeNull();
    expect(
      rows()[1].querySelector('.language-table__count')?.textContent,
    ).toContain('6');
  });

  it('ngôn ngữ mặc định: switch bị khóa; ngôn ngữ đã tắt: switch bỏ chọn', async () => {
    await open();

    const switches = rows().map((r) =>
      r.querySelector<HTMLInputElement>('.form-switch input')!,
    );
    expect(switches[0].disabled).toBe(true);
    expect(switches[1].disabled).toBe(false);
    expect(switches[2].checked).toBe(false);
  });

  it('tắt ngôn ngữ: PATCH isActive=false, xong toast, tải lại bảng và reload bộ chọn ngôn ngữ', async () => {
    const toast = TestBed.inject(ToastService);
    const success = vi.spyOn(toast, 'success');
    await open();

    const input =
      rows()[1].querySelector<HTMLInputElement>('.form-switch input')!;
    input.checked = false;
    input.dispatchEvent(new Event('change'));
    // Switch về đúng trạng thái đang lưu cho tới khi API xong
    expect(input.checked).toBe(true);

    const req = backend.expectOne('/api/v1/admin/languages/2');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush(apiOk({ ...en, isActive: false }));
    backend
      .expectOne('/api/v1/admin/languages')
      .flush(apiOk([vi_, { ...en, isActive: false }, ja]));
    await settle();

    expect(success).toHaveBeenCalledWith('admin.languages.disable_success', {
      name: 'English',
    });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(
      rows()[1].querySelector<HTMLInputElement>('.form-switch input')!.checked,
    ).toBe(false);
  });

  it('bật/tắt lỗi 4xx: toast error.<code>, switch giữ nguyên', async () => {
    const toast = TestBed.inject(ToastService);
    const error = vi.spyOn(toast, 'error');
    await open();

    const input =
      rows()[1].querySelector<HTMLInputElement>('.form-switch input')!;
    input.checked = false;
    input.dispatchEvent(new Event('change'));
    backend
      .expectOne('/api/v1/admin/languages/2')
      .flush(apiFail('BAD_REQUEST'), {
        status: 400,
        statusText: 'Bad Request',
      });
    backend.expectOne('/api/v1/admin/languages').flush(apiOk([vi_, en, ja]));
    await settle();

    expect(error).toHaveBeenCalledWith('error.bad_request');
    expect(input.checked).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it('đặt mặc định: PATCH /:id/default rồi tải lại và reload bộ chọn ngôn ngữ', async () => {
    await open();

    // Ngôn ngữ mặc định không có nút "Đặt làm mặc định"; ngôn ngữ đang hoạt động thì có và bấm được
    const setDefaultButton = (row: Element) =>
      Array.from(
        row.querySelectorAll<HTMLButtonElement>('.dropdown-item'),
      ).find((b) => b.textContent?.includes('admin.languages.set_default'));
    expect(setDefaultButton(rows()[0])).toBeUndefined();
    const button = setDefaultButton(rows()[1])!;
    expect(button.disabled).toBe(false);
    button.click();

    backend
      .expectOne('/api/v1/admin/languages/2/default')
      .flush(apiOk({ ...en, isDefault: true }));
    backend
      .expectOne('/api/v1/admin/languages')
      .flush(
        apiOk([{ ...en, isDefault: true }, { ...vi_, isDefault: false }, ja]),
      );
    await settle();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(rows()[0].textContent).toContain('en');
  });

  it('xóa ngôn ngữ còn bản dịch bài: mở hộp "không thể xóa", không gọi API xóa', async () => {
    openModal.mockReturnValue({
      componentInstance: { language: { set: vi.fn() } },
      result: Promise.resolve(),
    });
    await open();
    const page = harness.routeDebugElement!
      .componentInstance as LanguagesPageComponent;

    await page.remove(en);

    expect(openModal).toHaveBeenCalledTimes(1);
    expect(confirmOpen).not.toHaveBeenCalled();
  });

  it('xóa ngôn ngữ không còn bản dịch: xác nhận, DELETE, toast, tải lại và reload bộ chọn', async () => {
    const toast = TestBed.inject(ToastService);
    const success = vi.spyOn(toast, 'success');
    await open();
    const page = harness.routeDebugElement!
      .componentInstance as LanguagesPageComponent;

    const done = page.remove(ja);
    await Promise.resolve();
    backend.expectOne('/api/v1/admin/languages/3').flush(apiOk(null));
    await done;
    backend.expectOne('/api/v1/admin/languages').flush(apiOk([vi_, en]));
    await settle();

    expect(confirmOpen.mock.calls[0][0].subject).toBe('日本語 (ja)');
    expect(success).toHaveBeenCalledWith('admin.languages.delete_success', {
      name: '日本語',
    });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(rows()).toHaveLength(2);
  });

  it('bấm Hủy ở hộp xác nhận: không xóa, không tải lại', async () => {
    confirmed = false;
    await open();
    const page = harness.routeDebugElement!
      .componentInstance as LanguagesPageComponent;

    await page.remove(ja);

    backend.expectNone('/api/v1/admin/languages/3');
    expect(reload).not.toHaveBeenCalled();
  });

  it('lỗi tải (5xx): không hiện bảng', async () => {
    await harness.navigateByUrl('/admin/languages');
    backend
      .expectOne('/api/v1/admin/languages')
      .flush(apiFail('INTERNAL_ERROR'), {
        status: 500,
        statusText: 'Server Error',
      });
    harness.detectChanges();

    expect(root().querySelector('table')).toBeNull();
  });
});
