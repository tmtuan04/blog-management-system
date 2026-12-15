import { HttpTestingController } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { LanguageService } from '../../../core/i18n/language.service';
import { registerAppLocales } from '../../../core/i18n/locale';
import { Observable } from 'rxjs';
import {
  ConfirmOptions,
  ConfirmService,
} from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { Language } from '../../../core/models/language.model';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { PostEditPageComponent } from './post-edit-page.component';
import { PostEditNavigationState } from './post-form.form';
import { AdminPostDetail, AdminPostTranslation } from './post-form.models';

const LANGUAGES: Language[] = [
  { code: 'vi', name: 'Tiếng Việt', isDefault: true },
  { code: 'en', name: 'English', isDefault: false },
  { code: 'ja', name: '日本語', isDefault: false },
];

const CATEGORIES = [
  { id: 3, name: 'Du lịch', slug: 'du-lich' },
  { id: 5, name: 'Lập trình', slug: 'lap-trinh' },
];

function post(overrides: Partial<AdminPostDetail> = {}): AdminPostDetail {
  return {
    id: 42,
    languageCode: 'vi',
    category: { id: 5, name: 'Lập trình' },
    thumbnail: 'uploads/images/cover.webp',
    translations: [
      {
        code: 'vi',
        isOriginal: true,
        title: 'Hướng dẫn Angular',
        slug: 'huong-dan-angular',
        excerpt: null,
        content: '<p>Nội dung</p>',
        status: 'published',
        viewCount: 120,
        publishedAt: '2026-09-01T00:00:00.000Z',
        updatedAt: '2026-09-01T00:00:00.000Z',
      },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
    ...overrides,
  };
}

/** Bản dịch không phải bản gốc */
function translation(
  code: string,
  overrides: Partial<AdminPostTranslation> = {},
): AdminPostTranslation {
  return {
    code,
    isOriginal: false,
    title: `Title ${code}`,
    slug: `title-${code}`,
    excerpt: null,
    content: `<p>Content ${code}</p>`,
    status: 'draft',
    viewCount: 0,
    publishedAt: null,
    updatedAt: '2026-09-02T00:00:00.000Z',
    ...overrides,
  };
}

/** Bài có bản gốc vi, bản English đã đăng, bản tiếng Pháp (ngôn ngữ đã tắt) lưu trữ; chưa có bản 日本語 */
function postWithTranslations(): AdminPostDetail {
  const base = post();
  return post({
    translations: [
      base.translations[0],
      translation('en', {
        title: 'Angular tutorial',
        slug: 'angular-tutorial',
        status: 'published',
        viewCount: 30,
        publishedAt: '2026-09-03T00:00:00.000Z',
      }),
      translation('fr', { status: 'archived' }),
    ],
  });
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

describe('PostEditPageComponent', () => {
  let language: ReturnType<typeof languageStub>;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  /** `navigationState`: router state của lần điều hướng vào màn (màn tạo bài gửi bản dịch lưu lỗi) */
  async function setup(id = '42', navigationState?: PostEditNavigationState) {
    language = languageStub('vi');
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        { provide: LanguageService, useValue: language },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    if (navigationState) {
      // Test tạo component trực tiếp, không qua router: giả lần điều hướng đang chạy
      Object.defineProperty(TestBed.inject(Router), 'currentNavigation', {
        value: signal({ extras: { state: navigationState } }),
      });
    }
    const fixture = TestBed.createComponent(PostEditPageComponent);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    backend.expectOne('/api/v1/categories').flush(apiOk(CATEGORIES));
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);
    const stable = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const respond = async (body: object, status = 200) => {
      const req = backend.expectOne(`/api/v1/admin/posts/${id}`);
      expect(req.request.method).toBe('GET');
      if (status === 200) req.flush(apiOk(body));
      else
        req.flush(body, {
          status,
          statusText: status === 404 ? 'Not Found' : 'Error',
        });
      await stable();
    };
    const qa = <T extends HTMLElement = HTMLElement>(selector: string) =>
      Array.from(root.querySelectorAll<T>(selector));
    const text = (el: Element | null | undefined) =>
      el?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const tabLinks = () => qa('.translation-tabs .nav-link');
    /** Mở tab có chữ `label`, trả pane của tab đó (theo aria-controls) */
    const openTab = async (label: string) => {
      const link = tabLinks().find((tab) => text(tab)?.startsWith(label));
      expect(link, `tab ${label}`).toBeDefined();
      link!.click();
      await stable();
      return root.querySelector<HTMLElement>(
        `#${link!.getAttribute('aria-controls')}`,
      )!;
    };
    const dotOf = (label: string) =>
      tabLinks()
        .find((tab) => text(tab)?.startsWith(label))
        ?.querySelector('.translation-tabs__dot')?.className;
    return {
      fixture,
      page: fixture.componentInstance,
      root,
      q,
      qa,
      text,
      tabLinks,
      openTab,
      dotOf,
      stable,
      respond,
    };
  }

  afterEach(() => backend.verify());

  it('đang tải: placeholder, aria-busy; chưa có form', async () => {
    const { q } = await setup();
    expect(q('.placeholder-glow[aria-busy="true"]')).not.toBeNull();
    expect(q('#postForm')).toBeNull();
    backend.expectOne('/api/v1/admin/posts/42').flush(apiOk(post()));
  });

  it('tải xong: ngôn ngữ gốc chỉ đọc, danh mục chọn sẵn, ảnh bìa, form theo bài', async () => {
    const { q, page, respond } = await setup();
    await respond(post());

    const state = page.state();
    expect(state.status).toBe('ready');
    const languageInput = q<HTMLInputElement>('#postLanguage')!;
    expect(languageInput.value).toBe('Tiếng Việt');
    expect(languageInput.readOnly).toBe(true);
    expect(q<HTMLSelectElement>('#postCategory')!.selectedOptions[0].text).toBe(
      'Lập trình',
    );
    expect(
      q<HTMLImageElement>('.thumb-upload__preview img')?.getAttribute('src'),
    ).toBe('/uploads/images/cover.webp');
    expect(q('#postThumbnailLabel')?.textContent).toContain(
      'admin.post_form.thumbnail_shared',
    );
    if (state.status === 'ready') {
      expect(state.form.getRawValue()).toEqual({
        categoryId: 5,
        thumbnail: 'uploads/images/cover.webp',
        translations: {
          vi: {
            title: 'Hướng dẫn Angular',
            excerpt: '',
            content: '<p>Nội dung</p>',
            status: 'published',
          },
        },
      });
    }
  });

  it('ngôn ngữ gốc đã tắt: hiện mã viết hoa', async () => {
    const { q, respond } = await setup();
    await respond(post({ languageCode: 'fr' }));
    expect(q<HTMLInputElement>('#postLanguage')!.value).toBe('FR');
  });

  it('404: màn 404 tại chỗ', async () => {
    const { q, respond } = await setup();
    await respond(apiFail('NOT_FOUND'), 404);
    expect(q('app-error-page .not-found__code')?.textContent).toBe('404');
    expect(q('#postForm')).toBeNull();
  });

  it('bài của người khác (403): màn 403 tại chỗ', async () => {
    const { q, respond } = await setup();
    await respond(apiFail('FORBIDDEN'), 403);
    expect(q('app-error-page .not-found__code')?.textContent).toBe('403');
  });

  it('5xx: phần thân để trống (errorInterceptor đã báo)', async () => {
    const { q, page, respond } = await setup();
    await respond(apiFail('INTERNAL_ERROR'), 500);
    expect(page.state().status).toBe('failed');
    expect(q('app-error-page')).toBeNull();
    expect(q('#postForm')).toBeNull();
    expect(q('.placeholder-glow')).toBeNull();
  });

  it('id không phải số: màn 404, không gọi API', async () => {
    const { q, stable } = await setup('abc');
    await stable();
    backend.expectNone((req) => req.url.startsWith('/api/v1/admin/posts'));
    expect(q('app-error-page .not-found__code')?.textContent).toBe('404');
  });

  it('đổi sang bài khác trên cùng màn: tải bài mới', async () => {
    const { fixture, page, respond, stable } = await setup();
    await respond(post());
    fixture.componentRef.setInput('id', '43');
    await stable();
    expect(page.state().status).toBe('loading');
    backend.expectOne('/api/v1/admin/posts/43').flush(apiOk(post({ id: 43 })));
    await stable();
    const state = page.state();
    expect(state.status === 'ready' && state.post.id).toBe(43);
  });

  it('đổi ngôn ngữ giao diện: tải lại danh mục, giữ danh mục đã chọn', async () => {
    const { q, respond, stable } = await setup();
    await respond(post());
    language.current.set('en');
    await stable();
    backend.expectOne('/api/v1/categories').flush(
      apiOk([
        { id: 3, name: 'Travel', slug: 'travel' },
        { id: 5, name: 'Programming', slug: 'programming' },
      ]),
    );
    await stable();
    expect(q<HTMLSelectElement>('#postCategory')!.selectedOptions[0].text).toBe(
      'Programming',
    );
  });
  describe('tab ngôn ngữ', () => {
    it('thứ tự: bản gốc, ngôn ngữ đang hoạt động, rồi ngôn ngữ đã tắt; mở sẵn tab gốc', async () => {
      const { tabLinks, text, respond } = await setup();
      await respond(postWithTranslations());
      expect(tabLinks().map(text)).toEqual([
        'Tiếng Việt admin.posts.original_language',
        'English',
        '日本語 admin.post_form.no_translation_short',
        'FR admin.post_form.language_disabled_short',
      ]);
      expect(tabLinks()[0].classList).toContain('active');
    });

    it('chấm trạng thái: đã đăng xanh, nháp vàng, lưu trữ và chưa có là chấm rỗng', async () => {
      const { dotOf, respond } = await setup();
      await respond(
        post({
          translations: [
            post().translations[0],
            translation('en', { status: 'draft' }),
            translation('fr', { status: 'archived' }),
          ],
        }),
      );
      expect(dotOf('Tiếng Việt')).toContain('translation-tabs__dot--published');
      expect(dotOf('English')).toContain('translation-tabs__dot--draft');
      expect(dotOf('日本語')).toContain('translation-tabs__dot--none');
      expect(dotOf('FR')).toContain('translation-tabs__dot--none');
    });

    it('tab gốc: slug, lượt xem, ngày đăng, Xem trên blog, không xóa riêng được; form bản gốc', async () => {
      const { openTab, text, respond } = await setup();
      await respond(postWithTranslations());
      const pane = await openTab('Tiếng Việt');
      const meta = pane.querySelector('.translation-meta')!;
      expect(text(meta.querySelector('.translation-meta__slug'))).toBe(
        'huong-dan-angular',
      );
      expect(text(meta)).toContain('120 post.views');
      expect(meta.querySelector('time')?.getAttribute('datetime')).toBe(
        '2026-09-01T00:00:00.000Z',
      );
      expect(text(meta.querySelector('time'))).toBe('01/09/2026');
      const link = meta.querySelector<HTMLAnchorElement>('a.btn')!;
      expect(link.getAttribute('href')).toBe('/posts/huong-dan-angular');
      expect(link.target).toBe('_blank');
      expect(text(meta)).toContain('admin.post_form.original_not_deletable');
      expect(text(pane.querySelector('.post-form__head p'))).toBe(
        'admin.post_form.original · Tiếng Việt',
      );
      expect(
        pane.querySelector<HTMLTextAreaElement>('#postTitle-vi')!.value,
      ).toBe('Hướng dẫn Angular');
    });

    it('Xem trên blog ở tab khác ngôn ngữ giao diện: chuyển ngôn ngữ trước khi mở tab mới', async () => {
      const { root, openTab, respond } = await setup();
      await respond(postWithTranslations());
      const pane = await openTab('English');
      const link = pane.querySelector<HTMLAnchorElement>(
        '.translation-meta a.btn',
      )!;
      expect(link.getAttribute('href')).toBe('/posts/angular-tutorial');
      // jsdom không mở tab mới: chặn hành vi mặc định sau khi các handler đã chạy
      root.addEventListener('click', (event) => event.preventDefault());
      link.click();
      expect(language.use).toHaveBeenCalledWith('en');
    });

    it('Xem trên blog ở tab cùng ngôn ngữ giao diện: không đổi ngôn ngữ', async () => {
      const { root, openTab, respond } = await setup();
      await respond(postWithTranslations());
      const pane = await openTab('Tiếng Việt');
      root.addEventListener('click', (event) => event.preventDefault());
      pane.querySelector<HTMLAnchorElement>('.translation-meta a.btn')!.click();
      expect(language.use).not.toHaveBeenCalled();
    });

    it('bản dịch chưa đăng: nút Xem trên blog bị khóa, chưa có ngày đăng', async () => {
      const { openTab, respond } = await setup();
      await respond(
        post({ translations: [post().translations[0], translation('en')] }),
      );
      const pane = await openTab('English');
      const meta = pane.querySelector('.translation-meta')!;
      expect(meta.querySelector('a')).toBeNull();
      expect(meta.querySelector<HTMLButtonElement>('button')?.disabled).toBe(
        true,
      );
      expect(meta.querySelector('time')).toBeNull();
      expect(meta.textContent).not.toContain('original_not_deletable');
      expect(
        pane.querySelector<HTMLTextAreaElement>('#postTitle-en')!.value,
      ).toBe('Title en');
    });

    it('ngôn ngữ đã tắt: tab mã viết hoa, sửa được, không có Xem trên blog', async () => {
      const { openTab, text, respond } = await setup();
      await respond(postWithTranslations());
      const pane = await openTab('FR');
      expect(text(pane.querySelector('.post-form__head p'))).toBe(
        'admin.post_form.translation · FR',
      );
      expect(
        pane.querySelector('.translation-meta')?.textContent,
      ).not.toContain('view_on_blog');
      expect(
        pane.querySelector<HTMLTextAreaElement>('#postTitle-fr')!.disabled,
      ).toBe(false);
    });

    it('chưa có bản dịch: empty-state; Thêm bản dịch điền sẵn nội dung đang có ở tab gốc, trạng thái Nháp', async () => {
      const { page, openTab, text, dotOf, tabLinks, stable, respond } =
        await setup();
      await respond(postWithTranslations());
      const state = page.state();
      if (state.status !== 'ready') throw new Error('chưa tải xong');
      // Sửa tiêu đề bản gốc (chưa lưu): bản dịch mới lấy theo nội dung đang sửa
      state.form.controls.translations.controls['vi'].controls.title.setValue(
        'Tiêu đề đang sửa',
      );

      let pane = await openTab('日本語');
      expect(text(pane.querySelector('.empty-state__title'))).toBe(
        'admin.post_form.no_translation_title 日本語',
      );
      expect(pane.querySelector('app-post-translation-form')).toBeNull();
      pane.querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
      await stable();

      pane = await openTab('日本語');
      expect(pane.querySelector('.empty-state')).toBeNull();
      expect(text(pane.querySelector('.alert-inline[role="status"]'))).toBe(
        'admin.post_form.prefilled_hint',
      );
      expect(text(pane.querySelector('.post-form__head p'))).toBe(
        'admin.post_form.new_translation · 日本語',
      );
      expect(
        state.form.controls.translations.controls['ja'].getRawValue(),
      ).toEqual({
        title: 'Tiêu đề đang sửa',
        excerpt: '',
        content: '<p>Nội dung</p>',
        status: 'draft',
      });
      expect(dotOf('日本語')).toContain('translation-tabs__dot--draft');
      // Vẫn ở tab vừa thêm
      expect(
        text(tabLinks().find((tab) => tab.classList.contains('active'))),
      ).toBe('日本語');
    });

    it('tải lại bài: bỏ bản dịch mới chưa lưu, mở lại tab gốc', async () => {
      const { fixture, page, openTab, tabLinks, text, respond, stable } =
        await setup();
      await respond(postWithTranslations());
      const pane = await openTab('日本語');
      pane.querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
      await stable();

      fixture.componentRef.setInput('id', '43');
      await stable();
      backend
        .expectOne('/api/v1/admin/posts/43')
        .flush(apiOk({ ...postWithTranslations(), id: 43 }));
      await stable();
      expect(text(tabLinks()[2])).toBe(
        '日本語 admin.post_form.no_translation_short',
      );
      expect(tabLinks()[0].classList).toContain('active');
      const state = page.state();
      expect(
        state.status === 'ready' &&
          state.form.controls.translations.contains('ja'),
      ).toBe(false);
    });
  });
  describe('Lưu', () => {
    async function ready(body = postWithTranslations()) {
      const ctx = await setup();
      await ctx.respond(body);
      const state = ctx.page.state();
      if (state.status !== 'ready') throw new Error('chưa tải xong');
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      /** Bấm Lưu: nút ở thanh trên gửi form qua thuộc tính form, test phát thẳng sự kiện submit */
      const submit = async () => {
        ctx.q('#postForm')!.dispatchEvent(new Event('submit'));
        await ctx.stable();
      };
      const expectRequest = (method: string, url: string) =>
        backend.expectOne({ method, url: `/api/v1/admin/posts/42${url}` });
      const fail = async (
        method: string,
        url: string,
        status: number,
        code: string,
        errors?: { field: string; message: string }[],
      ) => {
        expectRequest(method, url).flush(apiFail(code, code, errors), {
          status,
          statusText: 'Error',
        });
        await ctx.stable();
      };
      const ok = async (
        method: string,
        url: string,
        saved: AdminPostDetail,
      ) => {
        expectRequest(method, url).flush(apiOk(saved));
        await ctx.stable();
      };
      const alertText = () => ctx.text(ctx.q('#postForm > .alert-inline'));
      const errorTabs = () =>
        ctx
          .tabLinks()
          .filter((tab) => tab.querySelector('.translation-tabs__dot--error'))
          .map((tab) => ctx.text(tab));
      const activeTab = () =>
        ctx.text(
          ctx.tabLinks().find((tab) => tab.classList.contains('active')),
        );
      const status = () => ctx.text(ctx.q('.editor-topbar__status'));
      const groups = state.form.controls.translations.controls;
      return {
        ...ctx,
        form: state.form,
        groups,
        success,
        submit,
        expectRequest,
        ok,
        fail,
        alertText,
        errorTabs,
        activeTab,
        status,
      };
    }

    /** Bài sau khi lưu: thêm bản 日本語, tiêu đề vi mới, sửa lúc `updatedAt` */
    function savedPost(updatedAt: string): AdminPostDetail {
      const base = postWithTranslations();
      return {
        ...base,
        category: { id: 3, name: 'Du lịch' },
        translations: [
          {
            ...base.translations[0],
            title: 'Hướng dẫn Angular mới',
            slug: 'huong-dan-angular-moi',
            updatedAt,
          },
          ...base.translations.slice(1),
          translation('ja', {
            title: 'Hướng dẫn Angular mới',
            slug: 'huong-dan-angular-moi-2',
            updatedAt,
          }),
        ],
      };
    }

    it('thanh trên: "Đã lưu lúc" theo lần sửa gần nhất (ngày khác thì kèm ngày), nút Lưu gửi form', async () => {
      const { q, status } = await ready();
      expect(status()).toMatch(
        /^admin\.post_form\.saved_at \d{2}\/\d{2}\/2026 \d{2}:\d{2}$/,
      );
      const save = q<HTMLButtonElement>('button[form="postForm"]')!;
      expect(save.type).toBe('submit');
      expect(save.textContent).toContain('common.save');
    });

    it('không có gì thay đổi: không gọi API, báo đã lưu', async () => {
      const { submit, success } = await ready();
      await submit();
      backend.expectNone((req) => req.method !== 'GET');
      expect(success).toHaveBeenCalledWith('admin.post_form.save_success');
    });

    it('form sai ở một tab: không gửi, mở tab đó, chấm đỏ, thông báo theo tab', async () => {
      const { groups, submit, alertText, errorTabs, activeTab } = await ready();
      groups['en'].controls.title.setValue('Ng');
      await submit();
      backend.expectNone((req) => req.method !== 'GET');
      expect(alertText()).toBe('admin.post_form.save_error_tab');
      expect(activeTab()).toBe('English admin.post_form.tab_has_error');
      expect(errorTabs()).toEqual(['English admin.post_form.tab_has_error']);
    });

    it('chưa chọn danh mục: thông báo chung, giữ tab đang mở', async () => {
      const { form, submit, alertText, activeTab } = await ready();
      form.controls.categoryId.setValue(null);
      await submit();
      expect(alertText()).toBe('admin.post_form.save_error');
      expect(activeTab()).toBe('Tiếng Việt admin.posts.original_language');
    });

    it('lưu lần lượt phần dùng chung, tab đã đổi, bản dịch mới; cập nhật slug và tab từ response', async () => {
      const ctx = await ready();
      const { form, groups, openTab, submit, success, status, text } = ctx;
      form.controls.categoryId.setValue(3);
      groups['vi'].controls.title.setValue('  Hướng dẫn Angular mới ');
      const jaPane = await openTab('日本語');
      jaPane.querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
      await ctx.stable();

      await submit();
      expect(status()).toBe('common.saving');
      const shared = ctx.expectRequest('PATCH', '');
      expect(shared.request.body).toEqual({ categoryId: 3 });
      shared.flush(
        apiOk({
          ...postWithTranslations(),
          category: { id: 3, name: 'Du lịch' },
        }),
      );
      await ctx.stable();

      const vi = ctx.expectRequest('PATCH', '/translations/vi');
      expect(vi.request.body).toEqual({ title: 'Hướng dẫn Angular mới' });
      vi.flush(apiOk(savedPost('2026-09-05T00:00:00.000Z')));
      await ctx.stable();

      const ja = ctx.expectRequest('POST', '/translations');
      expect(ja.request.body).toEqual({
        languageCode: 'ja',
        title: 'Hướng dẫn Angular mới',
        content: '<p>Nội dung</p>',
        status: 'draft',
      });
      // Tab en, fr không đổi: không gửi
      const now = new Date().toISOString();
      ja.flush(apiOk(savedPost(now)));
      await ctx.stable();

      expect(success).toHaveBeenCalledWith('admin.post_form.save_success');
      const state = ctx.page.state();
      expect(state.status === 'ready' && state.post.translations.length).toBe(
        4,
      );
      expect(status()).toMatch(/^admin\.post_form\.saved_at \d{2}:\d{2}$/);
      const viPane = await openTab('Tiếng Việt');
      expect(text(viPane.querySelector('.translation-meta__slug'))).toBe(
        'huong-dan-angular-moi',
      );
      const savedJa = await openTab('日本語');
      expect(text(savedJa.querySelector('.translation-meta__slug'))).toBe(
        'huong-dan-angular-moi-2',
      );
      expect(savedJa.querySelector('.alert-inline')).toBeNull();
      expect(text(savedJa.querySelector('.post-form__head p'))).toBe(
        'admin.post_form.translation · 日本語',
      );
    });

    it('một tab lỗi theo ô: gắn lỗi vào ô, chấm đỏ, mở tab đó; các phần sau vẫn được lưu', async () => {
      const ctx = await ready();
      const { groups, submit, fail, alertText, errorTabs, activeTab, q } = ctx;
      groups['vi'].controls.title.setValue('Tiêu đề bị trùng');
      groups['en'].controls.excerpt.setValue('New excerpt');
      await submit();
      await fail('PATCH', '/translations/vi', 400, 'VALIDATION_ERROR', [
        { field: 'title', message: 'Tiêu đề không hợp lệ' },
      ]);
      const en = ctx.expectRequest('PATCH', '/translations/en');
      expect(en.request.body).toEqual({ excerpt: 'New excerpt' });
      en.flush(apiOk(postWithTranslations()));
      await ctx.stable();

      expect(groups['vi'].controls.title.errors?.['server']).toEqual({
        message: 'Tiêu đề không hợp lệ',
      });
      expect(alertText()).toBe('admin.post_form.save_error_tab');
      expect(errorTabs()).toEqual([
        'Tiếng Việt admin.posts.original_languageadmin.post_form.tab_has_error',
      ]);
      expect(activeTab()).toContain('Tiếng Việt');
      expect(q('#postTitle-vi')?.classList).toContain('is-invalid');
      expect(ctx.success).not.toHaveBeenCalled();
    });

    it('lỗi danh mục của phần dùng chung: gắn vào ô danh mục, các tab vẫn được lưu', async () => {
      const ctx = await ready();
      const { form, groups, submit, fail, alertText, activeTab } = ctx;
      form.controls.categoryId.setValue(3);
      groups['en'].controls.title.setValue('Angular tutorial 2');
      await ctx.openTab('English');
      await submit();
      await fail('PATCH', '', 400, 'VALIDATION_ERROR', [
        { field: 'categoryId', message: 'Danh mục không tồn tại' },
      ]);
      await ctx.ok('PATCH', '/translations/en', postWithTranslations());
      expect(form.controls.categoryId.errors?.['server']).toBeDefined();
      expect(alertText()).toBe('admin.post_form.save_error');
      // Lỗi ở phần dùng chung (trên thanh tab): giữ tab đang mở
      expect(activeTab()).toBe('English');
    });

    it('bản dịch mới đã có ở nơi khác (409): câu riêng có tên ngôn ngữ, tab vẫn là bản dịch mới', async () => {
      const ctx = await ready();
      const pane = await ctx.openTab('日本語');
      pane.querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
      await ctx.stable();
      await ctx.openTab('Tiếng Việt');
      await ctx.submit();
      await ctx.fail('POST', '/translations', 409, 'CONFLICT', [
        { field: 'languageCode', message: 'Đã có' },
      ]);
      expect(ctx.alertText()).toBe('admin.post_form.translation_exists');
      expect(ctx.errorTabs()).toEqual(['日本語 admin.post_form.tab_has_error']);
      expect(ctx.activeTab()).toContain('日本語');
      const state = ctx.page.state();
      expect(
        state.status === 'ready' &&
          state.form.controls.translations.contains('ja'),
      ).toBe(true);
      expect(ctx.q('.tab-pane.active .alert-inline--success')).not.toBeNull();
    });

    it('ngôn ngữ vừa bị tắt (400 field languageCode): câu language_unavailable', async () => {
      const ctx = await ready();
      const pane = await ctx.openTab('日本語');
      pane.querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
      await ctx.stable();
      await ctx.submit();
      await ctx.fail('POST', '/translations', 400, 'VALIDATION_ERROR', [
        { field: 'languageCode', message: 'Ngôn ngữ đã tắt' },
      ]);
      expect(ctx.alertText()).toBe('admin.post_form.language_unavailable');
    });

    it('lỗi mạng ở một tab: không có thông báo trên form (đã có toast), tab có chấm đỏ', async () => {
      const ctx = await ready();
      ctx.groups['en'].controls.title.setValue('Angular tutorial 2');
      await ctx.submit();
      await ctx.fail('PATCH', '/translations/en', 500, 'INTERNAL_ERROR');
      expect(ctx.alertText()).toBeNull();
      expect(ctx.errorTabs()).toEqual([
        'English admin.post_form.tab_has_error',
      ]);
      expect(ctx.status()).toMatch(/^admin\.post_form\.saved_at/);
    });

    it('lưu lại sau khi lỗi: xóa thông báo và chấm đỏ cũ', async () => {
      const ctx = await ready();
      ctx.groups['en'].controls.title.setValue('Angular tutorial 2');
      await ctx.submit();
      await ctx.fail('PATCH', '/translations/en', 500, 'INTERNAL_ERROR');
      await ctx.submit();
      await ctx.ok('PATCH', '/translations/en', {
        ...postWithTranslations(),
        translations: postWithTranslations().translations.map((t) =>
          t.code === 'en' ? { ...t, title: 'Angular tutorial 2' } : t,
        ),
      });
      expect(ctx.errorTabs()).toEqual([]);
      expect(ctx.success).toHaveBeenCalledWith('admin.post_form.save_success');
    });
  });
  describe('Xóa bản dịch', () => {
    async function ready() {
      const ctx = await setup();
      await ctx.respond(postWithTranslations());
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      let answer!: (confirmed: boolean) => void;
      let options: ConfirmOptions | null = null;
      vi.spyOn(TestBed.inject(ConfirmService), 'open').mockImplementation(
        (opts) => {
          options = opts;
          return new Promise<boolean>((resolve) => (answer = resolve));
        },
      );
      const deleteButton = (pane: HTMLElement) =>
        Array.from(
          pane.querySelectorAll<HTMLButtonElement>('.translation-meta button'),
        ).find((b) => b.textContent?.includes('delete_translation'));
      /** Bấm "Xác nhận" trong hộp: chạy action như ConfirmDialogComponent, rồi đóng hộp */
      const confirmDelete = async (code: string) => {
        const action = options!.action as () => Observable<unknown>;
        action().subscribe();
        const req = backend.expectOne(
          `/api/v1/admin/posts/42/translations/${code}`,
        );
        expect(req.request.method).toBe('DELETE');
        req.flush(apiOk(null));
        answer(true);
        // Chờ phần sau `await confirm.open()` của component chạy xong
        await new Promise((resolve) => setTimeout(resolve));
        await ctx.stable();
      };
      const activeTab = () =>
        ctx.text(
          ctx.tabLinks().find((tab) => tab.classList.contains('active')),
        );
      return {
        ...ctx,
        success,
        deleteButton,
        confirmDelete,
        activeTab,
        options: () => options,
        cancel: async () => {
          answer(false);
          await new Promise((resolve) => setTimeout(resolve));
          await ctx.stable();
        },
      };
    }

    it('tab gốc không có nút xóa; tab bản dịch có', async () => {
      const { openTab, deleteButton } = await ready();
      expect(deleteButton(await openTab('Tiếng Việt'))).toBeUndefined();
      expect(deleteButton(await openTab('English'))).toBeDefined();
    });

    it('hỏi lại với tên ngôn ngữ và tiêu đề bản dịch; xóa xong tab về "Chưa có", vẫn mở tab đó', async () => {
      const ctx = await ready();
      const pane = await ctx.openTab('English');
      ctx.deleteButton(pane)!.click();
      await ctx.stable();
      expect(ctx.options()).toMatchObject({
        title: 'admin.post_form.delete_translation_confirm',
        message: 'admin.post_form.delete_translation_warning',
        params: { language: 'English' },
        subject: 'Angular tutorial',
        confirmText: 'admin.post_form.delete_translation',
      });
      await ctx.confirmDelete('en');

      expect(ctx.success).toHaveBeenCalledWith(
        'admin.post_form.translation_deleted',
        { language: 'English' },
      );
      expect(ctx.activeTab()).toBe(
        'English admin.post_form.no_translation_short',
      );
      expect(ctx.q('.tab-pane.active .empty-state')).not.toBeNull();
      const state = ctx.page.state();
      expect(
        state.status === 'ready' &&
          state.form.controls.translations.contains('en'),
      ).toBe(false);
      expect(
        state.status === 'ready' && state.post.translations.map((t) => t.code),
      ).toEqual(['vi', 'fr']);
    });

    it('hủy: không gọi API, giữ bản dịch', async () => {
      const ctx = await ready();
      ctx.deleteButton(await ctx.openTab('English'))!.click();
      await ctx.cancel();
      backend.expectNone((req) => req.method === 'DELETE');
      expect(ctx.activeTab()).toBe('English');
      expect(ctx.success).not.toHaveBeenCalled();
    });

    it('ngôn ngữ đã tắt: xóa xong mất tab, mở lại tab gốc', async () => {
      const ctx = await ready();
      ctx.deleteButton(await ctx.openTab('FR'))!.click();
      await ctx.stable();
      await ctx.confirmDelete('fr');
      expect(ctx.tabLinks().map(ctx.text)).toEqual([
        'Tiếng Việt admin.posts.original_language',
        'English',
        '日本語 admin.post_form.no_translation_short',
      ]);
      expect(ctx.activeTab()).toBe('Tiếng Việt admin.posts.original_language');
    });

    it('đang lưu: khóa nút xóa', async () => {
      const ctx = await ready();
      const state = ctx.page.state();
      if (state.status !== 'ready') throw new Error('chưa tải xong');
      state.form.controls.translations.controls['en'].controls.title.setValue(
        'Angular tutorial 2',
      );
      ctx.q('#postForm')!.dispatchEvent(new Event('submit'));
      await ctx.stable();
      const pane = await ctx.openTab('English');
      expect(ctx.deleteButton(pane)!.disabled).toBe(true);
      backend
        .expectOne('/api/v1/admin/posts/42/translations/en')
        .flush(apiOk(postWithTranslations()));
      await ctx.stable();
      expect(ctx.deleteButton(pane)!.disabled).toBe(false);
    });
  });
  describe('bản dịch lưu lỗi ở màn tạo bài', () => {
    const failed = (
      languageCode: string,
      overrides: Partial<
        NonNullable<PostEditNavigationState['failedTranslations']>[number]
      > = {},
    ) => ({
      languageCode,
      value: {
        title: `Bản ${languageCode}`,
        excerpt: 'Tóm tắt đã viết',
        content: `<p>Nội dung ${languageCode}</p>`,
        status: 'published' as const,
      },
      code: 'VALIDATION_ERROR' as const,
      errors: [{ field: 'title', message: 'Tiêu đề đã có' }],
      ...overrides,
    });

    it('mở lại thành tab "Bản dịch mới" với nội dung đã viết và lỗi của server, chấm đỏ, mở tab đó', async () => {
      const { page, text, tabLinks, q, respond } = await setup('42', {
        failedTranslations: [failed('en')],
      });
      await respond(post());

      const state = page.state();
      if (state.status !== 'ready') throw new Error('chưa tải xong');
      const group = state.form.controls.translations.controls['en'];
      expect(group.getRawValue()).toEqual({
        title: 'Bản en',
        excerpt: 'Tóm tắt đã viết',
        content: '<p>Nội dung en</p>',
        status: 'published',
      });
      expect(group.controls.title.errors?.['server']).toEqual({
        message: 'Tiêu đề đã có',
      });
      expect(text(q('#postForm > .alert-inline'))).toBe(
        'admin.post_form.translations_failed',
      );
      const active = tabLinks().find((tab) => tab.classList.contains('active'));
      expect(text(active)).toBe('English admin.post_form.tab_has_error');
      expect(
        active?.querySelector('.translation-tabs__dot--error'),
      ).not.toBeNull();
      const pane = q(`#${active!.getAttribute('aria-controls')}`)!;
      // Nội dung người dùng đã viết, không phải điền sẵn từ bản gốc
      expect(pane.querySelector('.alert-inline--success')).toBeNull();
      expect(text(pane.querySelector('.post-form__head p'))).toBe(
        'admin.post_form.new_translation · English',
      );
      expect(pane.querySelector('#postTitle-en')?.classList).toContain(
        'is-invalid',
      );
    });

    it('lỗi không gắn được vào ô (lỗi mạng): vẫn mở tab, có chấm đỏ', async () => {
      const { tabLinks, text, respond } = await setup('42', {
        failedTranslations: [
          failed('en', { code: 'NETWORK_ERROR', errors: [] }),
        ],
      });
      await respond(post());
      const en = tabLinks().find((tab) => text(tab)?.startsWith('English'));
      expect(en?.querySelector('.translation-tabs__dot--error')).not.toBeNull();
      expect(en?.classList).toContain('active');
    });

    it('bấm Lưu: tạo các bản dịch đó bằng POST', async () => {
      const { page, q, stable, respond } = await setup('42', {
        failedTranslations: [failed('en')],
      });
      await respond(post());
      const state = page.state();
      if (state.status !== 'ready') throw new Error('chưa tải xong');
      state.form.controls.translations.controls['en'].controls.title.setValue(
        'Angular tutorial',
      );
      q('#postForm')!.dispatchEvent(new Event('submit'));
      await stable();
      const req = backend.expectOne({
        method: 'POST',
        url: '/api/v1/admin/posts/42/translations',
      });
      expect(req.request.body).toEqual({
        languageCode: 'en',
        title: 'Angular tutorial',
        excerpt: 'Tóm tắt đã viết',
        content: '<p>Nội dung en</p>',
        status: 'published',
      });
      req.flush(apiOk(postWithTranslations()));
      await stable();
      expect(q('#postForm > .alert-inline')).toBeNull();
    });

    it('bỏ qua ngôn ngữ đã có bản dịch hoặc không còn hoạt động; không còn gì thì không báo', async () => {
      const { page, q, respond } = await setup('42', {
        failedTranslations: [failed('en'), failed('fr')],
      });
      await respond(postWithTranslations());
      const state = page.state();
      expect(
        state.status === 'ready' &&
          state.form.controls.translations.controls['en'].controls.title.value,
      ).toBe('Angular tutorial');
      expect(q('#postForm > .alert-inline')).toBeNull();
    });

    it('chỉ dùng một lần: đổi sang bài khác thì không mở lại', async () => {
      const { fixture, page, respond, stable } = await setup('42', {
        failedTranslations: [failed('en')],
      });
      await respond(post());
      fixture.componentRef.setInput('id', '43');
      await stable();
      backend
        .expectOne('/api/v1/admin/posts/43')
        .flush(apiOk(post({ id: 43 })));
      await stable();
      const state = page.state();
      expect(
        state.status === 'ready' &&
          state.form.controls.translations.contains('en'),
      ).toBe(false);
    });

    it('vào màn không có router state: không có tab bản dịch mới', async () => {
      const { page, respond } = await setup();
      await respond(post());
      const state = page.state();
      expect(
        state.status === 'ready' &&
          Object.keys(state.form.controls.translations.controls),
      ).toEqual(['vi']);
    });
  });

  describe('thay đổi chưa lưu', () => {
    async function ready() {
      const ctx = await setup();
      await ctx.respond(postWithTranslations());
      const state = ctx.page.state();
      if (state.status !== 'ready') throw new Error('chưa tải xong');
      const confirm = vi
        .spyOn(TestBed.inject(ConfirmService), 'open')
        .mockResolvedValue(false);
      const submit = async () => {
        ctx.q('#postForm')!.dispatchEvent(new Event('submit'));
        await ctx.stable();
      };
      /** Đóng / tải lại tab trình duyệt: `true` nghĩa là trình duyệt sẽ hỏi lại */
      const beforeUnload = () => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      };
      return {
        ...ctx,
        form: state.form,
        groups: state.form.controls.translations.controls,
        confirm,
        submit,
        beforeUnload,
      };
    }

    it('vừa tải xong: không hỏi khi rời màn, không chặn beforeunload', async () => {
      const { page, confirm, beforeUnload } = await ready();
      expect(page.hasUnsavedChanges()).toBe(false);
      expect(await page.confirmLeave()).toBe(true);
      expect(confirm).not.toHaveBeenCalled();
      expect(beforeUnload()).toBe(false);
    });

    it('chưa tải xong: rời màn không hỏi', async () => {
      const { page } = await setup();
      expect(page.confirmLeave()).toBe(true);
      backend.expectOne('/api/v1/admin/posts/42').flush(apiOk(post()));
    });

    it('sửa một bản dịch: hỏi lại trước khi rời màn, chặn beforeunload; sửa về như cũ thì thôi', async () => {
      const { page, groups, confirm, beforeUnload } = await ready();
      groups['en'].controls.excerpt.setValue('New excerpt');
      expect(page.hasUnsavedChanges()).toBe(true);
      expect(beforeUnload()).toBe(true);
      expect(await page.confirmLeave()).toBe(false);
      expect(confirm).toHaveBeenCalledWith({
        title: 'admin.post_form.leave_title',
        message: 'admin.post_form.leave_warning',
        confirmText: 'admin.post_form.leave_confirm',
      });
      confirm.mockResolvedValue(true);
      expect(await page.confirmLeave()).toBe(true);

      // Chỉ thêm khoảng trắng đầu cuối: khi lưu cũng bị cắt, coi như không đổi
      groups['en'].controls.excerpt.setValue('  ');
      expect(page.hasUnsavedChanges()).toBe(false);
    });

    it('đổi danh mục hoặc ảnh bìa: có thay đổi chưa lưu', async () => {
      const { page, form } = await ready();
      form.controls.categoryId.setValue(3);
      expect(page.hasUnsavedChanges()).toBe(true);
      form.controls.categoryId.setValue(5);
      form.controls.thumbnail.setValue(null);
      expect(page.hasUnsavedChanges()).toBe(true);
    });

    it('thêm bản dịch mới chưa lưu: có thay đổi chưa lưu', async () => {
      const ctx = await ready();
      const pane = await ctx.openTab('日本語');
      pane.querySelector<HTMLButtonElement>('.empty-state .btn')!.click();
      await ctx.stable();
      expect(ctx.page.hasUnsavedChanges()).toBe(true);
    });

    it('lưu xong: so với nội dung đã gửi, không phải nội dung server trả (server làm sạch HTML khác editor)', async () => {
      const { page, groups, submit, stable } = await ready();
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      groups['vi'].controls.content.setValue('<p>Nội dung <b>mới</b></p>');
      await submit();
      const req = backend.expectOne({
        method: 'PATCH',
        url: '/api/v1/admin/posts/42/translations/vi',
      });
      expect(req.request.body).toEqual({
        content: '<p>Nội dung <b>mới</b></p>',
      });
      const saved = postWithTranslations();
      saved.translations[0] = {
        ...saved.translations[0],
        content: '<p>Nội dung <strong>mới</strong></p>',
      };
      req.flush(apiOk(saved));
      await stable();
      expect(page.hasUnsavedChanges()).toBe(false);

      // Bấm Lưu lần nữa: không gửi lại nội dung
      await submit();
      backend.expectNone((r) => r.method !== 'GET');
      expect(success).toHaveBeenLastCalledWith('admin.post_form.save_success');

      // Sửa tiếp thì gửi phần đổi so với lần lưu trước
      groups['vi'].controls.title.setValue('Hướng dẫn Angular 2');
      expect(page.hasUnsavedChanges()).toBe(true);
      await submit();
      const next = backend.expectOne({
        method: 'PATCH',
        url: '/api/v1/admin/posts/42/translations/vi',
      });
      expect(next.request.body).toEqual({ title: 'Hướng dẫn Angular 2' });
      next.flush(apiOk(saved));
    });

    it('lưu lỗi: tab đó vẫn còn thay đổi chưa lưu', async () => {
      const { page, groups, submit, stable } = await ready();
      groups['en'].controls.title.setValue('Angular guide');
      await submit();
      backend
        .expectOne({
          method: 'PATCH',
          url: '/api/v1/admin/posts/42/translations/en',
        })
        .flush(apiFail('INTERNAL', 'INTERNAL'), {
          status: 500,
          statusText: 'Error',
        });
      await stable();
      expect(page.hasUnsavedChanges()).toBe(true);
    });
  });

  describe('Xem trước', () => {
    const modal = () =>
      document.querySelector<HTMLElement>('ngb-modal-window.post-preview');
    const modalText = (selector: string) =>
      modal()
        ?.querySelector(selector)
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    it('mở hộp với tab đang mở, có các ngôn ngữ đã có nội dung; đổi ngôn ngữ trong hộp thì tab đổi theo; rời màn thì đóng hộp', async () => {
      const { fixture, page, respond, openTab, q, stable, tabLinks, text } =
        await setup();
      await respond(postWithTranslations());
      const state = page.state();
      if (state.status !== 'ready') throw new Error('chưa tải xong');
      state.form.controls.translations.controls['en'].controls.title.setValue(
        'Angular guide',
      );
      await openTab('English');

      const button = q<HTMLButtonElement>(
        'button[aria-label="admin.post_form.preview"]',
      )!;
      expect(button.type).toBe('button');
      button.click();
      await stable();

      expect(modal()?.getAttribute('aria-labelledby')).toBe('postPreviewTitle');
      expect(modalText('.post-detail__title')).toBe('Angular guide');
      expect(modalText('.post-detail__category')).toBe('Lập trình');
      const select = modal()!.querySelector<HTMLSelectElement>(
        '#postPreviewLanguage',
      )!;
      // Tab "· Chưa có" (日本語) không có trong danh sách
      expect(Array.from(select.options).map((o) => o.value)).toEqual([
        'vi',
        'en',
        'fr',
      ]);

      select.value = 'vi';
      select.dispatchEvent(new Event('change'));
      await stable();
      expect(modalText('.post-detail__title')).toBe('Hướng dẫn Angular');
      expect(
        text(tabLinks().find((tab) => tab.classList.contains('active'))),
      ).toBe('Tiếng Việt admin.posts.original_language');

      fixture.destroy();
      await vi.waitFor(() => expect(modal()).toBeNull());
    });

    it('đang ở tab "· Chưa có": xem trước bản gốc', async () => {
      const { fixture, respond, openTab, q, stable } = await setup();
      await respond(postWithTranslations());
      await openTab('日本語');
      q<HTMLButtonElement>(
        'button[aria-label="admin.post_form.preview"]',
      )!.click();
      await stable();
      expect(modalText('.post-detail__title')).toBe('Hướng dẫn Angular');
      fixture.destroy();
      await vi.waitFor(() => expect(modal()).toBeNull());
    });
  });
});
