import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { PostCard } from '../../core/models/post-card.model';
import { registerAppLocales } from '../../core/i18n/locale';
import {
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { HomePageComponent, pageFromParam } from './home-page.component';
import { PublicCategory } from './home.models';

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

const category: PublicCategory = {
  id: 1,
  name: 'Lập trình',
  slug: 'lap-trinh',
  postCount: 3,
};

const meta = (page: number, total: number) => ({
  page,
  limit: 10,
  total,
  totalPages: Math.ceil(total / 10),
});

describe('pageFromParam', () => {
  it('số nguyên dương thì giữ, còn lại về trang 1', () => {
    expect(pageFromParam('3')).toBe(3);
    expect(pageFromParam(null)).toBe(1);
    expect(pageFromParam('0')).toBe(1);
    expect(pageFromParam('-2')).toBe(1);
    expect(pageFromParam('abc')).toBe(1);
    expect(pageFromParam('1.5')).toBe(1);
  });
});

describe('HomePageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([{ path: '', component: HomePageComponent }]),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Sidebar: test không kiểm tra thì trả rỗng ở đây
    backend
      .match(
        (req) =>
          req.url === '/api/v1/posts/popular' ||
          req.url === '/api/v1/categories',
      )
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(apiOk([])));
    backend.verify();
  });

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  async function open(url = '/'): Promise<void> {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  /** Trả danh sách bài của trang `page` */
  function respondPosts(page: number, items: PostCard[], total: number): void {
    backend
      .expectOne(
        (req) =>
          req.url === '/api/v1/posts' &&
          req.params.get('page') === String(page),
      )
      .flush(apiOk(items, meta(page, total)));
    harness.detectChanges();
  }

  it('đang tải: hiện skeleton', async () => {
    await open();

    expect(root().querySelector('app-post-card-skeleton')).not.toBeNull();

    respondPosts(1, [card('a')], 1);
    expect(root().querySelector('app-post-card-skeleton')).toBeNull();
  });

  it('tải xong: hiện thẻ bài và thanh phân trang', async () => {
    await open();
    const items = Array.from({ length: 10 }, (_, i) => card(`bai-${i}`));
    respondPosts(1, items, 25);

    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(10);
    expect(root().querySelector('.pagination-bar')?.textContent).toContain(
      '1–10 / 25',
    );
  });

  it('không có bài ở ngôn ngữ này: hiện trạng thái rỗng', async () => {
    await open();
    respondPosts(1, [], 0);

    expect(root().querySelector('.empty-state')).not.toBeNull();
    expect(root().querySelector('.pagination-bar')).toBeNull();
  });

  it('?page=2 trên URL: tải trang 2', async () => {
    await open('/?page=2');
    respondPosts(2, [card('x')], 11);

    expect(root().querySelector('.pagination-bar')?.textContent).toContain(
      '11–11 / 11',
    );
  });

  it('?page= vượt trang cuối: chuyển về trang cuối', async () => {
    await open('/?page=9');
    respondPosts(9, [], 25);
    await harness.fixture.whenStable();

    respondPosts(3, [card('cuoi')], 25);
    expect(root().querySelectorAll('.post-list app-post-card').length).toBe(1);
  });

  it('sidebar: "Đọc nhiều nhất" và danh mục có số bài', async () => {
    await open();
    respondPosts(1, [card('a')], 1);
    backend
      .expectOne('/api/v1/posts/popular?limit=5')
      .flush(apiOk([card('hot')]));
    backend.expectOne('/api/v1/categories').flush(apiOk([category]));
    harness.detectChanges();

    expect(
      root().querySelectorAll('.site-body__aside app-post-card').length,
    ).toBe(1);
    // Chip trên đầu: "Tất cả" + 1 danh mục
    expect(root().querySelectorAll('main .category-chip').length).toBe(2);
    expect(
      root().querySelector('.category-chips--wrap .category-chip')?.textContent,
    ).toContain('3');
  });
});
