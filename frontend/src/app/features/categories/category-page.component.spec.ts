import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LanguageService } from '../../core/i18n/language.service';
import { registerAppLocales } from '../../core/i18n/locale';
import { PostCard } from '../../core/models/post-card.model';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { CategoryDetail } from './categories.models';
import { CategoryPageComponent } from './category-page.component';

/** Trang chủ giả, để test chuyển về `/` */
@Component({ template: '' })
class HomeStubComponent {}

const card = (slug: string): PostCard => ({
  slug,
  title: `Bài ${slug}`,
  excerpt: 'Tóm tắt',
  thumbnail: null,
  category: { name: 'Lập trình', slug: 'lap-trinh' },
  author: { fullName: 'Nguyễn Văn An', avatar: null },
  publishedAt: '2026-11-20T08:00:00.000Z',
  viewCount: 12,
  readingMinutes: 3,
});

const detail = (
  slug: string,
  name = 'Lập trình',
  translations = [
    { code: 'vi', slug: 'lap-trinh' },
    { code: 'en', slug: 'programming' },
  ],
): CategoryDetail => ({ id: 1, name, slug, postCount: 12, translations });

const meta = (page: number, total: number) => ({
  page,
  limit: 10,
  total,
  totalPages: Math.ceil(total / 10),
});

describe('CategoryPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        provideRouter(
          [
            { path: '', component: HomeStubComponent },
            { path: 'categories/:slug', component: CategoryPageComponent },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Chip danh mục: test không kiểm tra thì trả rỗng ở đây
    backend
      .match('/api/v1/categories')
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(apiOk([])));
    backend.verify();
    localStorage.removeItem('lang'); // language.use() ghi lại
  });

  function el(selector: string): HTMLElement | null {
    return (harness.fixture.nativeElement as HTMLElement).querySelector(
      selector,
    );
  }

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  function respondDetail(slug: string, body: object, status = 200): void {
    backend
      .expectOne(`/api/v1/categories/${slug}`)
      .flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
    harness.detectChanges();
  }

  function respondPosts(
    slug: string,
    page: number,
    items: PostCard[],
    total: number,
  ): void {
    backend
      .expectOne(
        (req) =>
          req.url === `/api/v1/categories/${slug}/posts` &&
          req.params.get('page') === String(page),
      )
      .flush(apiOk(items, meta(page, total)));
    harness.detectChanges();
  }

  it('tải xong: tên danh mục, số bài, thẻ bài, chip đang xem được tô, đặt <title>', async () => {
    await open('/categories/lap-trinh');
    backend
      .expectOne('/api/v1/categories')
      .flush(
        apiOk([{ id: 1, name: 'Lập trình', slug: 'lap-trinh', postCount: 12 }]),
      );
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    respondPosts('lap-trinh', 1, [card('a'), card('b')], 2);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(el('.category-head__title')?.textContent?.trim()).toBe('Lập trình');
    expect(el('.category-head')?.textContent).toContain('12');
    expect(
      harness.fixture.nativeElement.querySelectorAll('.post-list app-post-card')
        .length,
    ).toBe(2);
    expect(el('.category-chip.is-active')?.textContent?.trim()).toBe(
      'Lập trình',
    );
    expect(TestBed.inject(Title).getTitle()).toContain('Lập trình');
  });

  it('slug không có: màn 404 tại chỗ, không có khung trang', async () => {
    await open('/categories/khong-co');
    respondDetail('khong-co', apiFail('NOT_FOUND'), 404);
    backend
      .expectOne('/api/v1/categories/khong-co/posts?page=1')
      .flush(apiFail('NOT_FOUND'), { status: 404, statusText: 'Not Found' });
    harness.detectChanges();

    expect(el('app-error-page')).not.toBeNull();
    expect(el('.site-body')).toBeNull();
  });

  it('danh mục chưa có bài: trạng thái rỗng và nút về trang chủ', async () => {
    await open('/categories/tin-tuc');
    respondDetail('tin-tuc', apiOk(detail('tin-tuc', 'Tin tức')));
    respondPosts('tin-tuc', 1, [], 0);

    expect(el('.empty-state')).not.toBeNull();
    expect(el('.empty-state a')?.getAttribute('href')).toBe('/');
    expect(el('.pagination-bar')).toBeNull();
  });

  it('?page=2: tải trang 2, <title> vẫn là tên danh mục', async () => {
    await open('/categories/lap-trinh?page=2');
    respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
    respondPosts('lap-trinh', 2, [card('x')], 11);

    expect(el('.pagination-bar')?.textContent).toContain('11–11 / 11');
    expect(TestBed.inject(Title).getTitle()).toContain('Lập trình');
  });

  describe('đổi ngôn ngữ (UC09, mục 3.4)', () => {
    async function changeLanguage(code: string): Promise<void> {
      await TestBed.inject(LanguageService).use(code);
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    }

    it('có slug ở ngôn ngữ mới: chuyển sang slug đó, tải bằng ngôn ngữ mới', async () => {
      await open('/categories/lap-trinh');
      respondDetail('lap-trinh', apiOk(detail('lap-trinh')));
      respondPosts('lap-trinh', 1, [card('a')], 1);

      await changeLanguage('en');

      expect(TestBed.inject(Router).url).toBe('/categories/programming');
      const req = backend.expectOne('/api/v1/categories/programming');
      expect(req.request.headers.get('Accept-Language')).toBe('en');
      req.flush(apiOk(detail('programming', 'Programming')));
      respondPosts('programming', 1, [card('b')], 1);
      expect(el('.category-head__title')?.textContent?.trim()).toBe(
        'Programming',
      );
    });

    it('không có ở ngôn ngữ mới: về trang chủ', async () => {
      await open('/categories/lap-trinh');
      respondDetail(
        'lap-trinh',
        apiOk(
          detail('lap-trinh', 'Lập trình', [{ code: 'vi', slug: 'lap-trinh' }]),
        ),
      );
      respondPosts('lap-trinh', 1, [card('a')], 1);

      await changeLanguage('en');

      expect(TestBed.inject(Router).url).toBe('/');
    });
  });
});
