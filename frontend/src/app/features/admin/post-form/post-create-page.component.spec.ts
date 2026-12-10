import { HttpTestingController } from '@angular/common/http/testing';
import { WritableSignal, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { LanguageService } from '../../../core/i18n/language.service';
import { registerAppLocales } from '../../../core/i18n/locale';
import { Language } from '../../../core/models/language.model';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { ThumbUploadComponent } from '../../../shared/components/thumb-upload/thumb-upload.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { PostCreatePageComponent } from './post-create-page.component';
import { AdminPostDetail } from './post-form.models';

const LANGUAGES: Language[] = [
  { code: 'vi', name: 'Tiếng Việt', isDefault: true },
  { code: 'en', name: 'English', isDefault: false },
  { code: 'fr', name: 'Français', isDefault: false },
];

const CATEGORIES = [
  { id: 3, name: 'Du lịch', slug: 'du-lich' },
  { id: 5, name: 'Lập trình', slug: 'lap-trinh' },
];

const ORIGINAL = { title: 'Ghi chép Hà Giang', content: '<p>Nội dung</p>' };

function createdPost(id = 42): AdminPostDetail {
  return {
    id,
    languageCode: 'vi',
    category: { id: 3, name: 'Du lịch' },
    thumbnail: null,
    translations: [],
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };
}

function languageStub(current: string) {
  const languages = signal(LANGUAGES);
  return {
    current: signal(current),
    uiLang: signal('vi'),
    languages,
    defaultLanguage: computed(
      () => languages().find((lang) => lang.isDefault) ?? null,
    ),
    use: vi.fn(),
  };
}

describe('PostCreatePageComponent', () => {
  beforeAll(() => registerAppLocales());

  let language: ReturnType<typeof languageStub>;
  let backend: HttpTestingController;

  async function setup(current = 'vi') {
    language = languageStub(current);
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        { provide: LanguageService, useValue: language },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PostCreatePageComponent);
    fixture.detectChanges();
    backend.expectOne('/api/v1/categories').flush(apiOk(CATEGORIES));
    await fixture.whenStable();

    const page = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);
    const qa = <T extends HTMLElement = HTMLElement>(selector: string) =>
      Array.from(root.querySelectorAll<T>(selector));
    const tabs = () =>
      qa('.translation-tabs .nav-link').map((tab) =>
        tab.textContent?.replace(/\s+/g, ' ').trim(),
      );
    const activeTab = () =>
      q('.translation-tabs .nav-link.active')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();
    /** Pane của tab đang mở (theo aria-controls: pane cũ còn class active trong lúc fade) */
    const activePane = () => {
      const id = q('.translation-tabs .nav-link.active')?.getAttribute(
        'aria-controls',
      );
      return id ? root.querySelector<HTMLElement>(`#${id}`) : null;
    };
    const activePaneHead = () =>
      activePane()
        ?.querySelector('.post-form__head p')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();
    const stable = () => fixture.whenStable();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    const toast = TestBed.inject(ToastService);
    const toastSuccess = vi.spyOn(toast, 'success');
    const toastError = vi.spyOn(toast, 'error');
    /** Bấm Lưu: nút ở thanh trên gửi form qua thuộc tính form, test phát thẳng sự kiện submit */
    const submit = async () => {
      q('#postForm')!.dispatchEvent(new Event('submit'));
      await stable();
    };
    const alertText = () =>
      q('#postForm .alert-inline[role="alert"]')?.textContent?.trim() ?? null;
    const saveButton = () => q<HTMLButtonElement>('button[form="postForm"]')!;
    /** Tab có chấm đỏ, kèm chữ "(có lỗi)" ẩn cho trình đọc màn hình */
    const errorTabs = () =>
      qa('.translation-tabs .nav-link')
        .filter((tab) => tab.querySelector('.translation-tabs__dot--error'))
        .map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim());
    return {
      fixture,
      page,
      q,
      qa,
      tabs,
      activeTab,
      activePane,
      activePaneHead,
      stable,
      navigate,
      toastSuccess,
      toastError,
      submit,
      alertText,
      saveButton,
      errorTabs,
    };
  }

  afterEach(() => backend.verify());

  it('phần dùng chung: ngôn ngữ gốc theo ngôn ngữ đang chọn, danh mục từ GET /categories', async () => {
    const { q, qa, page } = await setup('en');
    expect(page.form.controls.languageCode.value).toBe('en');
    expect(
      qa<HTMLOptionElement>('#postLanguage option').map((o) => o.textContent),
    ).toEqual(['Tiếng Việt', 'English', 'Français']);
    expect(q<HTMLSelectElement>('#postLanguage')?.value).toBe('en');
    expect(
      qa<HTMLOptionElement>('#postCategory option').map((o) =>
        o.textContent?.trim(),
      ),
    ).toEqual(['admin.post_form.category_placeholder', 'Du lịch', 'Lập trình']);
    expect(q('app-thumb-upload .thumb-upload__drop')).not.toBeNull();
    expect(q('app-multi-select .multi-select__placeholder')).not.toBeNull();
  });

  it('ngôn ngữ đang chọn không hoạt động: ngôn ngữ gốc là ngôn ngữ mặc định', async () => {
    const { page } = await setup('de');
    expect(page.form.controls.languageCode.value).toBe('vi');
  });

  it('ban đầu chỉ có tab bản gốc, không có ghi chú "không bắt buộc"', async () => {
    const { tabs, activePaneHead, activePane } = await setup();
    expect(tabs()).toEqual(['Tiếng Việt admin.posts.original_language']);
    expect(activePaneHead()).toBe('admin.post_form.original · Tiếng Việt');
    expect(activePane()?.querySelector('[role="note"]')).toBeNull();
    expect(activePane()?.querySelector('app-rich-text-editor')).not.toBeNull();
  });

  it('ô "Bản dịch" không có ngôn ngữ gốc', async () => {
    const { page, fixture, stable } = await setup();
    const options = () => page['translationOptions']().map((o) => o.value);
    expect(options()).toEqual(['en', 'fr']);
    page.form.controls.languageCode.setValue('en');
    fixture.detectChanges();
    await stable();
    expect(options()).toEqual(['vi', 'fr']);
  });

  it('chọn một ngôn ngữ: thêm tab và mở tab đó, có ghi chú "không bắt buộc"', async () => {
    const { page, stable, tabs, activeTab, activePaneHead, activePane } =
      await setup();
    page.form.controls.translationCodes.setValue(['fr']);
    await stable();
    expect(tabs()).toEqual([
      'Tiếng Việt admin.posts.original_language',
      'Français',
    ]);
    expect(activeTab()).toBe('Français');
    expect(activePaneHead()).toBe('admin.post_form.translation · Français');
    expect(activePane()?.querySelector('[role="note"]')?.textContent).toContain(
      'admin.post_form.translation_optional_hint',
    );
    expect(Object.keys(page.form.controls.translations.controls)).toEqual([
      'fr',
    ]);
  });

  it('chọn nhiều ngôn ngữ một lúc ("Chọn tất cả"): giữ tab đang mở, tab theo thứ tự ngôn ngữ', async () => {
    const { page, stable, tabs, activeTab } = await setup();
    page.form.controls.translationCodes.setValue(['en', 'fr']);
    await stable();
    expect(tabs()).toEqual([
      'Tiếng Việt admin.posts.original_language',
      'English',
      'Français',
    ]);
    expect(activeTab()).toBe('Tiếng Việt admin.posts.original_language');
  });

  it('bỏ chọn tab đang mở: về tab gốc; chọn lại thì nội dung vẫn còn', async () => {
    const { page, stable, tabs, activeTab } = await setup();
    const codes = page.form.controls.translationCodes;
    codes.setValue(['en']);
    await stable();
    page.form.controls.translations.controls['en'].controls.title.setValue(
      'Ha Giang notes',
    );

    codes.setValue([]);
    await stable();
    expect(tabs()).toEqual(['Tiếng Việt admin.posts.original_language']);
    expect(activeTab()).toBe('Tiếng Việt admin.posts.original_language');
    expect(page.form.controls.translations.controls['en']).toBeUndefined();

    codes.setValue(['en']);
    await stable();
    expect(
      page.form.controls.translations.controls['en'].controls.title.value,
    ).toBe('Ha Giang notes');
  });

  it('đổi ngôn ngữ gốc sang ngôn ngữ đang là bản dịch: bỏ tab bản dịch đó, tab gốc đổi nhãn, giữ nội dung gốc', async () => {
    const { page, fixture, stable, tabs, activeTab, activePaneHead } =
      await setup();
    page.form.controls.translationCodes.setValue(['en', 'fr']);
    page.form.controls.original.controls.title.setValue('Ghi chép Hà Giang');
    await stable();

    page.form.controls.languageCode.setValue('en');
    fixture.detectChanges();
    await stable();

    expect(page.form.controls.translationCodes.value).toEqual(['fr']);
    expect(tabs()).toEqual([
      'English admin.posts.original_language',
      'Français',
    ]);
    expect(activeTab()).toBe('English admin.posts.original_language');
    expect(activePaneHead()).toBe('admin.post_form.original · English');
    expect(page.form.controls.original.controls.title.value).toBe(
      'Ghi chép Hà Giang',
    );
  });

  it('form hợp lệ khi đủ bản gốc và danh mục, tab bản dịch để trống', async () => {
    const { page, stable } = await setup();
    page.form.controls.translationCodes.setValue(['en']);
    await stable();
    expect(page.form.valid).toBe(false);

    page.form.patchValue({
      categoryId: 3,
      original: { title: 'Ghi chép Hà Giang', content: '<p>Nội dung</p>' },
    });
    expect(page.form.valid).toBe(true);
  });

  it('đổi ngôn ngữ giao diện: tải lại danh mục', async () => {
    const { fixture, stable, qa } = await setup();
    language.current.set('en');
    fixture.detectChanges();
    backend
      .expectOne('/api/v1/categories')
      .flush(apiOk([{ id: 3, name: 'Travel', slug: 'travel' }]));
    await stable();
    expect(
      qa<HTMLOptionElement>('#postCategory option').map((o) =>
        o.textContent?.trim(),
      ),
    ).toEqual(['admin.post_form.category_placeholder', 'Travel']);
  });
  it('thanh trên: link về danh sách, trạng thái "Nháp" (đang gửi thì "Đang lưu..."), nút Xem trước rồi Lưu', async () => {
    const { page, q, qa, submit, stable } = await setup();
    const text = (selector: string) =>
      q(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const back = q<HTMLAnchorElement>('.editor-topbar > a.icon-btn')!;
    expect(back.getAttribute('href')).toBe('/admin/posts');
    expect(back.getAttribute('aria-label')).toBe('admin.post_form.back');
    expect(text('.editor-topbar__status')).toBe('post.status.draft');
    expect(
      qa('.editor-topbar__actions > .btn').map((b) =>
        b.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['admin.post_form.preview', 'common.save']);

    page.form.patchValue({ categoryId: 3, original: ORIGINAL });
    await submit();
    expect(text('.editor-topbar__status')).toBe('common.saving');
    backend.expectOne('/api/v1/admin/posts').flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Server Error',
    });
    await stable();
    expect(text('.editor-topbar__status')).toBe('post.status.draft');
  });

  describe('Xem trước', () => {
    const modal = () =>
      document.querySelector<HTMLElement>('ngb-modal-window.post-preview');
    const modalText = (selector: string) =>
      modal()
        ?.querySelector(selector)
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    it('mở hộp với tab đang mở; đổi ngôn ngữ trong hộp thì tab trên form đổi theo; rời màn thì đóng hộp', async () => {
      const { fixture, page, stable, q, activeTab } = await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      page.form.controls.translationCodes.setValue(['en']);
      await stable();
      page.form.controls.translations.controls['en'].controls.title.setValue(
        'Ha Giang notes',
      );

      const button = q<HTMLButtonElement>(
        'button[aria-label="admin.post_form.preview"]',
      )!;
      expect(button.type).toBe('button');
      button.click();
      await stable();

      expect(modal()?.querySelector('.modal-dialog')?.classList).toContain(
        'modal-fullscreen',
      );
      expect(modal()?.getAttribute('aria-labelledby')).toBe('postPreviewTitle');
      expect(modalText('.post-detail__title')).toBe('Ha Giang notes');
      expect(
        modal()?.querySelector('.post-preview__page')?.getAttribute('lang'),
      ).toBe('en');
      expect(modalText('.post-detail__category')).toBe('Du lịch');

      const select = modal()!.querySelector<HTMLSelectElement>(
        '#postPreviewLanguage',
      )!;
      select.value = 'original';
      select.dispatchEvent(new Event('change'));
      await stable();
      expect(modalText('.post-detail__title')).toBe('Ghi chép Hà Giang');
      expect(activeTab()).toBe('Tiếng Việt admin.posts.original_language');

      // Hộp đóng có hiệu ứng mờ dần: chờ tới khi gỡ khỏi trang
      fixture.destroy();
      await vi.waitFor(() => expect(modal()).toBeNull());
    });
  });

  describe('Lưu', () => {
    const POSTS_URL = '/api/v1/admin/posts';
    const translationsUrl = (id = 42) => `${POSTS_URL}/${id}/translations`;

    it('form sai: không gọi API, báo lỗi trên đầu form, đánh dấu ô lỗi', async () => {
      const { submit, alertText, q } = await setup();
      await submit();
      backend.expectNone(POSTS_URL);
      expect(alertText()).toBe('admin.post_form.save_error');
      expect(q('#postCategory')?.classList).toContain('is-invalid');
    });

    it('chỉ tab bản dịch sai: chấm đỏ trên tab, mở tab đó, focus ô lỗi, câu save_error_tab', async () => {
      const { page, stable, submit, alertText, activeTab, errorTabs } =
        await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      page.form.controls.translationCodes.setValue(['en', 'fr']);
      await stable();
      // Tab English đã nhập dở (tiêu đề quá ngắn), tab Français để trống
      page.form.controls.translations.controls['en'].controls.title.setValue(
        'Ha',
      );
      expect(activeTab()).toBe('Tiếng Việt admin.posts.original_language');

      await submit();
      backend.expectNone(POSTS_URL);
      expect(alertText()).toBe('admin.post_form.save_error_tab');
      expect(activeTab()).toBe('English admin.post_form.tab_has_error');
      expect(errorTabs()).toEqual(['English admin.post_form.tab_has_error']);
      expect(document.activeElement?.id).toBe('postTitle-en');
    });

    it('chỉ có tab bản gốc: câu save_error (không nhắc tới tab)', async () => {
      const { page, submit, alertText } = await setup();
      page.form.patchValue({ categoryId: 3 });
      await submit();
      expect(alertText()).toBe('admin.post_form.save_error');
    });

    it('thành công, không có bản dịch: POST /admin/posts, toast, sang màn sửa bài thay URL hiện tại', async () => {
      const { page, submit, navigate, toastSuccess, toastError } =
        await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      await submit();

      const req = backend.expectOne(POSTS_URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        languageCode: 'vi',
        categoryId: 3,
        translation: { ...ORIGINAL, status: 'draft' },
      });
      req.flush(apiOk(createdPost()), { status: 201, statusText: 'Created' });

      expect(toastSuccess).toHaveBeenCalledWith('admin.post_form.save_success');
      expect(toastError).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/admin/posts', 42, 'edit'], {
        state: { failedTranslations: [] },
        replaceUrl: true,
      });
    });

    it('bản dịch lưu lần lượt, bỏ tab trống; bản lỗi không chặn bản sau và mang nội dung qua router state', async () => {
      const { page, stable, submit, navigate, toastSuccess, toastError } =
        await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      page.form.controls.translationCodes.setValue(['en', 'fr']);
      await stable();
      // Tab English để trống: không gửi
      const fr = { title: 'Carnet de Ha Giang', content: '<p>Contenu</p>' };
      page.form.controls.translations.controls['fr'].patchValue(fr);
      const frValue =
        page.form.controls.translations.controls['fr'].getRawValue();
      await submit();

      backend
        .expectOne(POSTS_URL)
        .flush(apiOk(createdPost()), { status: 201, statusText: 'Created' });
      const frReq = backend.expectOne(translationsUrl());
      expect(frReq.request.body).toEqual({
        languageCode: 'fr',
        ...fr,
        status: 'draft',
      });
      frReq.flush(
        apiFail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
          { field: 'title', message: 'Tiêu đề đã có' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );

      expect(toastSuccess).not.toHaveBeenCalled();
      expect(toastError).toHaveBeenCalledWith(
        'admin.post_form.translations_failed',
        { count: 1 },
      );
      expect(navigate).toHaveBeenCalledWith(['/admin/posts', 42, 'edit'], {
        state: {
          failedTranslations: [
            {
              languageCode: 'fr',
              value: frValue,
              code: 'VALIDATION_ERROR',
              errors: [{ field: 'title', message: 'Tiêu đề đã có' }],
            },
          ],
        },
        replaceUrl: true,
      });
    });

    it('nhiều bản dịch: gửi bản sau khi bản trước xong (không song song)', async () => {
      const { page, stable, submit, navigate } = await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      page.form.controls.translationCodes.setValue(['en', 'fr']);
      await stable();
      page.form.controls.translations.controls['en'].patchValue({
        title: 'Ha Giang notes',
        content: '<p>Content</p>',
      });
      page.form.controls.translations.controls['fr'].patchValue({
        title: 'Carnet de Ha Giang',
        content: '<p>Contenu</p>',
      });
      await submit();

      backend.expectOne(POSTS_URL).flush(apiOk(createdPost()));
      const enReq = backend.expectOne(translationsUrl());
      expect(enReq.request.body.languageCode).toBe('en');
      enReq.flush(apiFail('CONFLICT'), { status: 409, statusText: 'Conflict' });

      const frReq = backend.expectOne(translationsUrl());
      expect(frReq.request.body.languageCode).toBe('fr');
      expect(navigate).not.toHaveBeenCalled();
      frReq.flush(apiOk(createdPost()));

      const state = navigate.mock.calls[0][1]?.state as {
        failedTranslations: { languageCode: string; code: string }[];
      };
      expect(
        state.failedTranslations.map((f) => [f.languageCode, f.code]),
      ).toEqual([['en', 'CONFLICT']]);
    });

    it('400 với lỗi bản gốc (translation.title): gắn vào ô của tab gốc, chấm đỏ tab gốc, không sang trang', async () => {
      const { page, stable, submit, alertText, errorTabs, navigate, q } =
        await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      page.form.controls.translationCodes.setValue(['en']);
      await stable();
      await submit();

      backend
        .expectOne(POSTS_URL)
        .flush(
          apiFail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
            { field: 'translation.title', message: 'Tiêu đề quá ngắn' },
          ]),
          { status: 400, statusText: 'Bad Request' },
        );
      await stable();

      backend.expectNone(translationsUrl());
      expect(navigate).not.toHaveBeenCalled();
      expect(
        page.form.controls.original.controls.title.hasError('server'),
      ).toBe(true);
      expect(errorTabs()).toEqual([
        expect.stringMatching(/^Tiếng Việt .*admin\.post_form\.tab_has_error$/),
      ]);
      expect(alertText()).toBe('admin.post_form.save_error_tab');
      expect(q('#postTitle-vi')?.classList).toContain('is-invalid');
    });

    it('lỗi không gắn được vào ô (404 danh mục đã xóa): câu theo mã lỗi trên đầu form', async () => {
      const { page, submit, alertText, navigate, stable } = await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      await submit();
      backend
        .expectOne(POSTS_URL)
        .flush(apiFail('NOT_FOUND'), { status: 404, statusText: 'Not Found' });
      await stable();
      expect(alertText()).toBe('error.not_found');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('5xx: không thêm thông báo trên form (errorInterceptor đã hiện toast), mở lại nút Lưu', async () => {
      const { page, submit, alertText, saveButton, stable } = await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      await submit();
      expect(saveButton().getAttribute('aria-busy')).toBe('true');
      backend.expectOne(POSTS_URL).flush(apiFail('INTERNAL_ERROR'), {
        status: 500,
        statusText: 'Server Error',
      });
      await stable();
      expect(alertText()).toBeNull();
      expect(saveButton().getAttribute('aria-busy')).not.toBe('true');
    });

    it('đang gửi: bấm Lưu lần nữa không gửi thêm', async () => {
      const { page, submit } = await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      await submit();
      await submit();
      backend.expectOne(POSTS_URL).flush(apiOk(createdPost()));
    });

    it('còn ảnh đang tải: khóa nút Lưu, gửi form cũng không gọi API', async () => {
      const { fixture, page, submit, saveButton, stable } = await setup();
      page.form.patchValue({ categoryId: 3, original: ORIGINAL });
      const thumb = fixture.debugElement.query(
        By.directive(ThumbUploadComponent),
      ).componentInstance as unknown as { pending: WritableSignal<boolean> };
      thumb.pending.set(true);
      await stable();
      expect(saveButton().disabled).toBe(true);
      expect(saveButton().title).toBe('admin.editor.uploading');

      await submit();
      backend.expectNone(POSTS_URL);

      thumb.pending.set(false);
      await stable();
      expect(saveButton().disabled).toBe(false);
    });
  });
});
