import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { registerAppLocales } from '../../../core/i18n/locale';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminPostsPageComponent } from './admin-posts-page.component';
import { AdminPostListItem } from './admin-posts.models';

const post = (id: number, overrides: Partial<AdminPostListItem> = {}) =>
  ({
    id,
    title: `Bài viết ${id}`,
    languageCode: 'vi',
    category: { id: 5, name: 'Du lịch' },
    thumbnail: null,
    translations: [
      { code: 'vi', status: 'published' },
      { code: 'en', status: 'draft' },
    ],
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }) satisfies AdminPostListItem;

const meta = (page: number, total: number, limit = 10) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

describe('AdminPostsPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting([
          { path: 'admin/posts', component: AdminPostsPageComponent },
        ]),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  function el(selector: string): HTMLElement | null {
    return (harness.fixture.nativeElement as HTMLElement).querySelector(
      selector,
    );
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(
      (harness.fixture.nativeElement as HTMLElement).querySelectorAll(selector),
    );
  }

  function expectList(params = '') {
    return backend.expectOne(
      (r) => r.url === '/api/v1/admin/posts' && r.params.toString() === params,
    );
  }

  it('đang tải: skeleton 5 dòng và câu "Đang tải" cho trình đọc màn hình', async () => {
    await harness.navigateByUrl('/admin/posts');

    expect(all('tbody.placeholder-glow tr')).toHaveLength(5);
    expect(el('[role="status"]')).not.toBeNull();
    expect(el('.empty-state')).toBeNull();

    expectList().flush(apiOk([], meta(1, 0)));
  });

  it('có dữ liệu: một dòng mỗi bài, badge theo trạng thái, link sửa bài', async () => {
    await harness.navigateByUrl('/admin/posts');
    expectList().flush(
      apiOk(
        [
          post(2, { thumbnail: 'uploads/images/a.jpg' }),
          post(1, {
            translations: [{ code: 'vi', status: 'archived' }],
          }),
        ],
        meta(1, 2),
      ),
    );
    harness.detectChanges();

    const rows = all('tbody:not(.placeholder-glow) tr');
    expect(rows).toHaveLength(2);
    expect(el('[role="status"]')).toBeNull();

    const title =
      rows[0].querySelector<HTMLAnchorElement>('.post-table__title');
    expect(title?.textContent?.trim()).toBe('Bài viết 2');
    expect(title?.getAttribute('href')).toBe('/admin/posts/2/edit');
    expect(rows[0].querySelector('img.post-table__image')).not.toBeNull();
    expect(rows[1].querySelector('.post-table__no-image')).not.toBeNull();

    const badges = rows[0].querySelectorAll('.status-badge');
    expect(badges[0].classList).toContain('status-badge--success');
    expect(badges[0].querySelector('.status-badge__code')?.textContent).toBe(
      'VI',
    );
    expect(badges[1].classList).toContain('status-badge--warning');
    expect(
      rows[1]
        .querySelector('.status-badge')
        ?.classList.contains('status-badge--muted'),
    ).toBe(true);
  });

  it('không có bài: empty-state có nút viết bài đầu tiên, không có bảng', async () => {
    await harness.navigateByUrl('/admin/posts');
    expectList().flush(apiOk([], meta(1, 0)));
    harness.detectChanges();

    expect(el('table')).toBeNull();
    expect(el('.empty-state')).not.toBeNull();
    expect(el('.empty-state a.btn')?.getAttribute('href')).toBe(
      '/admin/posts/new',
    );
  });

  it('đọc page từ query string, đổi trang thì tải lại', async () => {
    await harness.navigateByUrl('/admin/posts?page=2');
    expectList('page=2').flush(apiOk([post(11)], meta(2, 11)));

    await harness.navigateByUrl('/admin/posts');
    expectList().flush(apiOk([post(1)], meta(1, 11)));
    harness.detectChanges();

    expect(el('.post-table__title')?.textContent?.trim()).toBe('Bài viết 1');
  });

  it('trang vượt quá trang cuối: thay URL bằng trang cuối rồi tải lại', async () => {
    await harness.navigateByUrl('/admin/posts?page=9');
    expectList('page=9').flush(apiOk([], meta(9, 15)));
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/admin/posts?page=2');
    expectList('page=2').flush(apiOk([post(11)], meta(2, 15)));
    harness.detectChanges();

    expect(el('.empty-state')).toBeNull();
    expect(all('tbody:not(.placeholder-glow) tr')).toHaveLength(1);
  });

  it('lỗi 5xx: không hiện bảng, không báo "chưa có bài" (toast do interceptor)', async () => {
    await harness.navigateByUrl('/admin/posts');
    expectList().flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Server Error',
    });
    harness.detectChanges();

    expect(el('table')).toBeNull();
    expect(el('.empty-state')).toBeNull();
  });
});
