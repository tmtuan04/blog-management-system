import { HttpTestingController } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../../core/i18n/language.service';
import { registerAppLocales } from '../../../core/i18n/locale';
import { Language } from '../../../core/models/language.model';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { PostEditPageComponent } from './post-edit-page.component';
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

  async function setup(id = '42') {
    language = languageStub('vi');
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        { provide: LanguageService, useValue: language },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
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
      expect(pane.querySelector('.translation-meta .btn')).toBeNull();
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
});
