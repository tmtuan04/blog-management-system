import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { AdminPage } from './admin-pages.models';
import { PageEditPageComponent } from './page-edit-page.component';
import { PageEditForm } from './page-edit.form';

const URL = '/api/v1/admin/pages/about';

const page = (): AdminPage => ({
  key: 'about',
  isVisible: true,
  updatedAt: '2026-08-01T00:00:00.000Z',
  translations: [
    {
      code: 'vi',
      name: 'Tiếng Việt',
      isDefault: true,
      title: 'Giới thiệu',
      content: '<p>Nội dung</p>',
    },
    {
      code: 'en',
      name: 'English',
      isDefault: false,
      title: 'About',
      content: '<p>Content</p>',
    },
  ],
});

describe('PageEditPageComponent', () => {
  let fixture: ComponentFixture<PageEditPageComponent>;
  let backend: HttpTestingController;
  const confirmOpen = vi.fn(() => Promise.resolve(false));

  beforeEach(async () => {
    confirmOpen.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        { provide: ConfirmService, useValue: { open: confirmOpen } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PageEditPageComponent);
    fixture.componentRef.setInput('key', 'about');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => backend.verify());

  const root = () => fixture.nativeElement as HTMLElement;
  const el = (selector: string) => root().querySelector<HTMLElement>(selector);

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function load(): Promise<PageEditForm> {
    backend.expectOne(URL).flush(apiOk(page()));
    await settle();
    const state = fixture.componentInstance.state();
    if (state.status !== 'ready') throw new Error(state.status);
    return state.form;
  }

  async function submit(): Promise<void> {
    el('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  const tabsWithError = () =>
    Array.from(root().querySelectorAll('[ngbNavLink], .nav-link'))
      .filter((tab) => tab.querySelector('.translation-tabs__dot--error'))
      .map((tab) => tab.textContent);

  it('mỗi ngôn ngữ một tab, mở tab mặc định; tên trang theo ngôn ngữ mặc định', async () => {
    await load();
    expect(root().querySelectorAll('.nav-link')).toHaveLength(2);
    expect(el('.nav-link.active')?.textContent).toContain('Tiếng Việt');
    expect(el('h1')?.textContent).toContain('Giới thiệu');
    expect(el('a[target="_blank"]')?.getAttribute('href')).toBe('/pages/about');
  });

  it('lưu mọi tab trong một PUT (tiêu đề đã trim), toast, không còn thay đổi chưa lưu', async () => {
    const form = await load();
    form.controls.isVisible.setValue(false);
    form.controls.translations.controls['vi'].controls.title.setValue(
      '  Về Inkwell ',
    );
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    await submit();

    const req = backend.expectOne(URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      isVisible: false,
      translations: [
        { code: 'vi', title: 'Về Inkwell', content: '<p>Nội dung</p>' },
        { code: 'en', title: 'About', content: '<p>Content</p>' },
      ],
    });
    expect((el('button[type=submit]') as HTMLButtonElement).disabled).toBe(
      true,
    );
    const saved = page();
    saved.translations[0].title = 'Về Inkwell';
    req.flush(apiOk(saved));
    await settle();

    expect(TestBed.inject(ToastService).toasts()[0]).toMatchObject({
      key: 'admin.page_edit.save_success',
      params: { page: 'Về Inkwell' },
    });
    expect(el('h1')?.textContent).toContain('Về Inkwell');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('ngôn ngữ mặc định trống: không gọi API, chấm đỏ đúng tab, câu lỗi dưới ô', async () => {
    const form = await load();
    form.controls.translations.controls['vi'].setValue({
      title: '',
      content: '',
    });
    await submit();

    expect(tabsWithError()).toHaveLength(1);
    expect(tabsWithError()[0]).toContain('Tiếng Việt');
    expect(el('[role=alert]')?.textContent).toContain(
      'admin.page_edit.error_summary',
    );
    expect(root().textContent).toContain('validation.page_title_length');
    expect(root().textContent).toContain('validation.page_content_required');
  });

  it('ngôn ngữ khác điền thiếu: mở tab đó, lỗi ở ô còn trống; điền đủ hoặc xóa cả hai thì hết lỗi', async () => {
    const form = await load();
    const en = form.controls.translations.controls['en'];
    en.controls.content.setValue('');
    await submit();

    expect(el('.nav-link.active')?.textContent).toContain('English');
    expect(tabsWithError()).toHaveLength(1);
    expect(en.controls.title.valid).toBe(true);
    expect(root().textContent).toContain('validation.page_translation_pair');

    // Xóa nốt tiêu đề: ô nội dung tự hết lỗi
    en.controls.title.setValue('');
    expect(en.valid).toBe(true);
    await submit();
    const req = backend.expectOne(URL);
    expect(req.request.body.translations[1]).toEqual({
      code: 'en',
      title: '',
      content: '',
    });
    req.flush(apiOk(page()));
  });

  it('lỗi field của backend: hiện câu theo key dịch dưới ô, mở tab lỗi', async () => {
    await load();
    await submit();
    backend
      .expectOne(URL)
      .flush(
        apiFail('VALIDATION_ERROR', 'x', [
          { field: 'translations.en.content', message: 'câu của backend' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );
    await settle();

    expect(el('.nav-link.active')?.textContent).toContain('English');
    expect(root().textContent).toContain('validation.page_translation_pair');
    expect(root().textContent).not.toContain('câu của backend');
  });

  it('lỗi 4xx không gắn được vào ô: error.<code> trên đầu form', async () => {
    await load();
    await submit();
    backend
      .expectOne(URL)
      .flush(apiFail('FORBIDDEN'), { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(el('[role=alert]')?.textContent).toContain('error.forbidden');
  });

  it('key không có: màn 404 tại chỗ', async () => {
    backend
      .expectOne(URL)
      .flush(apiFail('NOT_FOUND'), { status: 404, statusText: 'Not Found' });
    await settle();
    expect(el('app-error-page')).not.toBeNull();
  });

  it('rời màn: chỉ hỏi khi còn thay đổi chưa lưu', async () => {
    const form = await load();
    expect(fixture.componentInstance.confirmLeave()).toBe(true);
    expect(confirmOpen).not.toHaveBeenCalled();

    form.controls.isVisible.setValue(false);
    expect(await fixture.componentInstance.confirmLeave()).toBe(false);
    expect(confirmOpen).toHaveBeenCalledTimes(1);
  });
});
