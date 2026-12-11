import { HttpTestingController } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../../core/i18n/language.service';
import { Language } from '../../../core/models/language.model';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { PostEditPageComponent } from './post-edit-page.component';
import { AdminPostDetail } from './post-form.models';

const LANGUAGES: Language[] = [
  { code: 'vi', name: 'Tiếng Việt', isDefault: true },
  { code: 'en', name: 'English', isDefault: false },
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
    return { fixture, page: fixture.componentInstance, q, stable, respond };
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
});
