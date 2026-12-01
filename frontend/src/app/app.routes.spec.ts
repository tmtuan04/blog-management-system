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
import { TranslatedTitleStrategy } from './core/i18n/translated-title.strategy';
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
      error: {
        not_found_title: 'Không tìm thấy trang',
        forbidden_title: 'Bạn không có quyền truy cập',
      },
    });
    await firstValueFrom(translate.use('vi'));
    harness = await RouterTestingHarness.create();
  });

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
