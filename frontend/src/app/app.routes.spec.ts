import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  Router,
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { authGuard } from './core/auth/auth.guard';
import { AuthService } from './core/auth/auth.service';
import { RoleCode } from './core/models/auth-user.model';
import { fakeJwt } from './core/testing/jwt.testing';
import { TranslatedTitleStrategy } from './core/i18n/translated-title.strategy';
import { PostEditPageComponent } from './features/admin/post-form/post-edit-page.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';

describe('app.routes', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService(),
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('vi', {
      common: { site_name: 'Inkwell' },
      admin: {
        posts: { title: 'Bài viết của bạn', title_all: 'Tất cả bài viết' },
        post_form: {
          create_title: 'Viết bài mới',
          edit_title: 'Sửa bài viết',
        },
      },
      error: {
        not_found_title: 'Không tìm thấy trang',
        forbidden_title: 'Bạn không có quyền truy cập',
      },
    });
    await firstValueFrom(translate.use('vi'));
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => localStorage.clear());

  function loginAs(role: RoleCode): void {
    TestBed.inject(AuthService).setSession({
      accessToken: fakeJwt(3600),
      refreshToken: 'refresh',
      user: {
        id: 1,
        fullName: 'Test',
        email: 't@example.com',
        avatar: null,
        role,
      },
    });
  }

  function el(selector: string): HTMLElement | null {
    return (harness.fixture.nativeElement as HTMLElement).querySelector(
      selector,
    );
  }

  it('URL không khớp: màn 404 trong layout public, URL giữ nguyên', async () => {
    await harness.navigateByUrl('/khong-co/trang-nay');
    expect(el('.site-header')).not.toBeNull();
    expect(el('.not-found__code')?.textContent?.trim()).toBe('404');
    expect(TestBed.inject(Router).url).toBe('/khong-co/trang-nay');
    expect(TestBed.inject(Title).getTitle()).toBe(
      'Không tìm thấy trang · Inkwell',
    );
  });

  it('/403: màn 403 dùng lại khối .not-found', async () => {
    await harness.navigateByUrl('/403');
    expect(el('.not-found__code')?.textContent?.trim()).toBe('403');
    expect(el('.not-found__title')?.textContent?.trim()).toBe(
      'Bạn không có quyền truy cập',
    );
    expect(TestBed.inject(Title).getTitle()).toBe(
      'Bạn không có quyền truy cập · Inkwell',
    );
  });

  it('/ thuộc nhóm public (nhóm public đứng trước nhóm auth)', async () => {
    await harness.navigateByUrl('/');
    expect(el('.site-header')).not.toBeNull();
    expect(el('.auth-layout')).toBeNull();
    expect(el('.not-found')).toBeNull();
  });

  it('URL lạ trong /admin cũng về 404 của layout public', async () => {
    await harness.navigateByUrl('/admin/khong-co');
    expect(el('.not-found__code')?.textContent?.trim()).toBe('404');
    expect(el('.admin-layout')).toBeNull();
  });

  describe('/admin/posts (roleGuard blog_owner)', () => {
    it('khách: về /login kèm returnUrl', async () => {
      await harness.navigateByUrl('/admin/posts?page=2');
      expect(TestBed.inject(Router).url).toBe(
        '/login?returnUrl=%2Fadmin%2Fposts%3Fpage%3D2',
      );
    });

    it('user: màn 403 thay vì admin-layout', async () => {
      loginAs('user');
      await harness.navigateByUrl('/admin/posts');
      expect(el('.not-found__code')?.textContent?.trim()).toBe('403');
      // Giữ URL trên thanh địa chỉ (skipLocationChange) đã test ở guards.spec.ts
      expect(el('.admin-layout')).toBeNull();
    });

    it.each<[RoleCode, string]>([
      ['blog_owner', 'Bài viết của bạn'],
      ['super_admin', 'Tất cả bài viết'],
    ])(
      '%s: vào màn trong admin-layout, tiêu đề theo key dịch',
      async (role, title) => {
        loginAs(role);
        await harness.navigateByUrl('/admin/posts');
        expect(el('.admin-layout')).not.toBeNull();
        expect(el('.admin-content h1')?.textContent?.trim()).toBe(title);
        expect(TestBed.inject(Title).getTitle()).toBe(`${title} · Inkwell`);
      },
    );

    it('/admin chuyển sang /admin/posts', async () => {
      loginAs('blog_owner');
      await harness.navigateByUrl('/admin');
      expect(TestBed.inject(Router).url).toBe('/admin/posts');
    });
  });

  describe('/admin/posts/new, /admin/posts/:id/edit (A5, roleGuard blog_owner)', () => {
    it('khách: về /login kèm returnUrl', async () => {
      await harness.navigateByUrl('/admin/posts/new');
      expect(TestBed.inject(Router).url).toBe(
        '/login?returnUrl=%2Fadmin%2Fposts%2Fnew',
      );
    });

    it('user: màn 403, không có thanh soạn bài', async () => {
      loginAs('user');
      await harness.navigateByUrl('/admin/posts/3/edit');
      expect(el('.not-found__code')?.textContent?.trim()).toBe('403');
      expect(el('.editor-topbar')).toBeNull();
    });

    it.each<[RoleCode, string]>([
      ['blog_owner', 'Bài viết của bạn'],
      ['super_admin', 'Tất cả bài viết'],
    ])(
      '%s: /admin/posts/new trong editor-layout, không có admin-layout',
      async (role) => {
        loginAs(role);
        await harness.navigateByUrl('/admin/posts/new');
        expect(el('.editor-topbar')).not.toBeNull();
        expect(el('.admin-layout')).toBeNull();
        expect(el('.editor-page h1')?.textContent?.trim()).toBe('Viết bài mới');
        expect(TestBed.inject(Title).getTitle()).toBe('Viết bài mới · Inkwell');
      },
    );

    it('/admin/posts/:id/edit: nhận id từ route', async () => {
      loginAs('blog_owner');
      const page = await harness.navigateByUrl(
        '/admin/posts/12/edit',
        PostEditPageComponent,
      );
      expect(page.id()).toBe('12');
      expect(el('.editor-topbar')).not.toBeNull();
      expect(el('.admin-layout')).toBeNull();
      expect(TestBed.inject(Title).getTitle()).toBe('Sửa bài viết · Inkwell');
    });

    it('/admin/editor-demo (màn thử của A4) đã bỏ: 404', async () => {
      loginAs('blog_owner');
      await harness.navigateByUrl('/admin/editor-demo');
      expect(el('.not-found__code')?.textContent?.trim()).toBe('404');
    });
  });

  it('thứ tự nhóm: public đầu tiên, ** cuối cùng; /admin có authGuard', () => {
    expect(routes[0]).toMatchObject({
      path: '',
      component: PublicLayoutComponent,
    });
    expect(routes.at(-1)?.path).toBe('**');
    expect(routes.find((r) => r.path === 'admin')?.canActivate).toContain(
      authGuard,
    );
  });
});
