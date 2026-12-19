import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../core/auth/auth.service';
import { RoleCode } from '../core/models/auth-user.model';
import { apiOk, provideApiTesting } from '../core/testing/provide-api-testing';
import { AdminLayoutComponent } from './admin-layout/admin-layout.component';
import { EditorLayoutComponent } from './editor-layout/editor-layout.component';
import { PublicLayoutComponent } from './public-layout/public-layout.component';

@Component({ template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class BlankComponent {}

@Component({
  imports: [EditorLayoutComponent],
  template: `
    <app-editor-layout>
      <span class="editor-topbar__status" editorStatus>status</span>
      <button type="button" class="btn btn-primary btn-sm" editorActions>
        save
      </button>
      <form id="postForm">body</form>
    </app-editor-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class EditorPageComponent {}

const NAMES: Record<RoleCode, string> = {
  user: 'Lê Minh Cường',
  blog_owner: 'Nguyễn Văn An',
  super_admin: 'Super Admin',
};

describe('layouts', () => {
  let harness: RouterTestingHarness;
  let auth: AuthService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: provideApiTesting([
        {
          path: 'admin',
          children: [
            { path: 'posts/new', component: EditorPageComponent },
            {
              path: '',
              component: AdminLayoutComponent,
              children: [{ path: '**', component: BlankComponent }],
            },
          ],
        },
        {
          path: '',
          component: PublicLayoutComponent,
          children: [{ path: '**', component: BlankComponent }],
        },
      ]),
    });
    auth = TestBed.inject(AuthService);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Link trang tĩnh của public-layout: test không kiểm tra thì trả rỗng ở đây
    const backend = TestBed.inject(HttpTestingController);
    backend
      .match('/api/v1/pages')
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(apiOk([])));
    backend.verify();
    localStorage.clear();
  });

  function loginAs(role: RoleCode): void {
    auth.setSession({
      accessToken: 'access',
      refreshToken: 'refresh',
      user: {
        id: 1,
        fullName: NAMES[role],
        email: `${role}@blog.local`,
        avatar: null,
        role,
      },
    });
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function hrefs(selector: string): string[] {
    return Array.from(root().querySelectorAll<HTMLAnchorElement>(selector)).map(
      (a) => a.getAttribute('href') ?? '',
    );
  }

  async function open(url: string, role: RoleCode | null): Promise<void> {
    if (role) loginAs(role);
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  describe('public-layout: header theo trạng thái phiên (phase 2 mục 4.1)', () => {
    it('khách: "Đăng nhập", "Bắt đầu"; không có "Viết bài", menu tài khoản', async () => {
      await open('/', null);
      expect(hrefs('.site-header__actions a')).toEqual(['/login', '/register']);
      expect(root().querySelector('app-user-menu')).toBeNull();
    });

    it('khách đang đọc bài: link đăng nhập, đăng ký kèm returnUrl, đổi theo trang', async () => {
      await open('/posts/bai-1', null);
      expect(hrefs('.site-header__actions a')).toEqual([
        '/login?returnUrl=%2Fposts%2Fbai-1',
        '/register?returnUrl=%2Fposts%2Fbai-1',
      ]);
      await open('/search?q=abc', null);
      expect(hrefs('.site-header__login')).toEqual([
        '/login?returnUrl=%2Fsearch%3Fq%3Dabc',
      ]);
    });

    it('user: menu tài khoản có họ tên, email; không có "Viết bài", mục quản trị', async () => {
      await open('/', 'user');
      expect(root().querySelector('.site-header__write')).toBeNull();
      expect(root().querySelector('.site-header__login')).toBeNull();
      const menu = root().querySelector('app-user-menu') as HTMLElement;
      expect(menu.textContent).toContain('Lê Minh Cường');
      expect(menu.textContent).toContain('user@blog.local');
      expect(menu.querySelector('.avatar--initials')?.textContent).toBe('LC');
      expect(hrefs('app-user-menu a')).toEqual(['/profile']);
    });

    it('blog_owner: "Viết bài" và "Quản lý bài viết", không có "Trang quản trị"', async () => {
      await open('/', 'blog_owner');
      expect(hrefs('.site-header__write')).toEqual(['/admin/posts/new']);
      expect(hrefs('app-user-menu a')).toEqual(['/profile', '/admin/posts']);
    });

    it('super_admin: thêm "Trang quản trị"', async () => {
      await open('/', 'super_admin');
      expect(hrefs('.site-header__write')).toEqual(['/admin/posts/new']);
      expect(hrefs('app-user-menu a')).toEqual([
        '/profile',
        '/admin/posts',
        '/admin/users',
      ]);
    });

    it('đăng xuất ở tab khác: header về trạng thái khách', async () => {
      await open('/', 'user');
      auth.clearSession();
      harness.detectChanges();
      expect(root().querySelector('app-user-menu')).toBeNull();
      expect(hrefs('.site-header__actions a')).toEqual(['/login', '/register']);
    });

    it('link trang tĩnh: chỉ trang đang hiển thị, tên theo file dịch (UC11)', async () => {
      await open('/', null);
      const backend = TestBed.inject(HttpTestingController);
      expect(hrefs('.site-footer a')).toEqual([]);
      backend.expectOne('/api/v1/pages').flush(
        apiOk([
          { key: 'about', title: 'Tiêu đề trong CSDL' },
          { key: 'privacy', title: 'Chính sách' },
        ]),
      );
      harness.detectChanges();

      expect(hrefs('.site-footer a')).toEqual([
        '/pages/about',
        '/pages/privacy',
      ]);
      expect(root().querySelector('.site-footer a')?.textContent).toBe(
        'footer.about',
      );
      expect(hrefs('.site-header__nav a')).toEqual(['/', '/pages/about']);
    });

    it('trang Giới thiệu bị ẩn: menu header không có link', async () => {
      await open('/', null);
      TestBed.inject(HttpTestingController)
        .expectOne('/api/v1/pages')
        .flush(apiOk([{ key: 'contact', title: 'Liên hệ' }]));
      harness.detectChanges();
      expect(hrefs('.site-header__nav a')).toEqual(['/']);
    });

    it('ô tìm kiếm chuyển tới /search?q= (đã trim)', async () => {
      await open('/', null);
      const input = root().querySelector<HTMLInputElement>('#siteSearch')!;
      input.value = '  angular signals ';
      input.form!.dispatchEvent(new Event('submit', { cancelable: true }));
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/search?q=angular%20signals');
    });

    it('nút 🔍 mobile mở thanh tìm kiếm, nút ← đóng lại', async () => {
      await open('/', null);
      const toggle = root().querySelector<HTMLButtonElement>(
        '[aria-controls="siteSearchBar"]',
      )!;
      toggle.click();
      harness.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      root().querySelector<HTMLButtonElement>('#siteSearchBar button')!.click();
      harness.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
    });
  });

  describe('user-menu: đăng xuất (UC04)', () => {
    it('gửi refreshToken, xóa phiên, về /', async () => {
      await open('/bai-viet', 'user');
      const logout = Array.from(
        root().querySelectorAll<HTMLButtonElement>('app-user-menu button'),
      ).find((b) => b.textContent?.includes('menu.logout'))!;
      logout.click();
      harness.detectChanges();
      expect(logout.disabled).toBe(true);

      const req = TestBed.inject(HttpTestingController).expectOne(
        '/api/v1/auth/logout',
      );
      expect(req.request.body).toEqual({ refreshToken: 'refresh' });
      req.flush(apiOk(null));
      await harness.fixture.whenStable();

      expect(auth.isLoggedIn()).toBe(false);
      expect(TestBed.inject(Router).url).toBe('/');
      harness.detectChanges();
      expect(hrefs('.site-header__actions a')).toEqual(['/login', '/register']);
    });
  });

  describe('admin-layout: sidebar theo role (phase 2 mục 4.3)', () => {
    it('blog_owner: chỉ "Bài viết" và "Về trang blog"', async () => {
      await open('/admin/posts', 'blog_owner');
      expect(hrefs('aside .admin-sidebar__link')).toEqual([
        '/admin/posts',
        '/',
      ]);
    });

    it('super_admin: đủ 5 mục', async () => {
      await open('/admin/users', 'super_admin');
      expect(hrefs('aside .admin-sidebar__nav a')).toEqual([
        '/admin/posts',
        '/admin/users',
        '/admin/categories',
        '/admin/languages',
        '/admin/pages',
      ]);
    });

    it('mục của trang đang mở có is-active + aria-current', async () => {
      await open('/admin/users', 'super_admin');
      const active = root().querySelector(
        'aside .admin-sidebar__link.is-active',
      );
      expect(active?.getAttribute('href')).toBe('/admin/users');
      expect(active?.getAttribute('aria-current')).toBe('page');
    });

    it('menu tài khoản: Hồ sơ, Về trang blog', async () => {
      await open('/admin/posts', 'blog_owner');
      expect(hrefs('app-user-menu a')).toEqual(['/profile', '/']);
    });
  });

  describe('editor-layout', () => {
    it('chèn trạng thái, nút của màn vào thanh trên; nội dung vào main.editor-page', async () => {
      await open('/admin/posts/new', 'blog_owner');
      const topbar = root().querySelector('.editor-topbar') as HTMLElement;
      expect(topbar.querySelector('.editor-topbar__status')?.textContent).toBe(
        'status',
      );
      const actions = topbar.querySelector('.editor-topbar__actions')!;
      // Thứ tự như phase 2: ngôn ngữ, (theme), nút của màn, menu tài khoản
      expect(
        Array.from(actions.children).map((child) =>
          child.tagName.toLowerCase(),
        ),
      ).toEqual([
        'app-language-switcher',
        'app-theme-toggle',
        'button',
        'app-user-menu',
      ]);
      expect(root().querySelector('main.editor-page #postForm')).not.toBeNull();
      expect(hrefs('app-user-menu a')).toEqual([
        '/profile',
        '/admin/posts',
        '/',
      ]);
    });
  });
});
