import { HttpTestingController } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../../core/i18n/language.service';
import { Language } from '../../../core/models/language.model';
import {
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { PostCreatePageComponent } from './post-create-page.component';

const LANGUAGES: Language[] = [
  { code: 'vi', name: 'Tiếng Việt', isDefault: true },
  { code: 'en', name: 'English', isDefault: false },
  { code: 'fr', name: 'Français', isDefault: false },
];

const CATEGORIES = [
  { id: 3, name: 'Du lịch', slug: 'du-lich' },
  { id: 5, name: 'Lập trình', slug: 'lap-trinh' },
];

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
});
