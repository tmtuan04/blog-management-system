import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { AuthService } from '../../../core/auth/auth.service';
import { OAUTH_RETURN_URL_KEY } from '../../../core/auth/return-url';
import { API_INTERCEPTORS } from '../../../core/interceptors';
import { apiFail, apiOk } from '../../../core/testing/provide-api-testing';
import { REFRESH_TOKEN_KEY } from '../../../core/auth/token-storage';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  OauthCallbackPageComponent,
  oauthErrorCode,
} from './oauth-callback-page.component';

describe('oauthErrorCode', () => {
  it('giữ mã OAuth backend gửi, mã lạ hoặc không có thành OAUTH_FAILED', () => {
    expect(oauthErrorCode('OAUTH_NO_EMAIL')).toBe('OAUTH_NO_EMAIL');
    expect(oauthErrorCode('ACCOUNT_LOCKED')).toBe('ACCOUNT_LOCKED');
    expect(oauthErrorCode('OAUTH_CODE_INVALID')).toBe('OAUTH_CODE_INVALID');
    expect(oauthErrorCode('NETWORK_ERROR')).toBe('OAUTH_FAILED');
    expect(oauthErrorCode('<script>')).toBe('OAUTH_FAILED');
    expect(oauthErrorCode(undefined)).toBe('OAUTH_FAILED');
  });
});

@Component({
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BlankComponent {}

describe('OauthCallbackPageComponent', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'oauth/callback', component: OauthCallbackPageComponent },
            { path: '**', component: BlankComponent },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(withInterceptors(API_INTERCEPTORS)),
        provideHttpClientTesting(),
        provideTranslateService(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  const el = () => harness.fixture.nativeElement as HTMLElement;

  it('có code: hiện spinner, đổi mã lấy phiên, về / bằng replaceUrl', async () => {
    const navigate = vi.spyOn(router, 'navigateByUrl');
    await harness.navigateByUrl('/oauth/callback?code=one-time');
    expect(el().querySelector('[role=status] .spinner-border')).not.toBeNull();
    expect(el().textContent).toContain('auth.logging_in');

    const req = http.expectOne('/api/v1/auth/oauth/exchange');
    expect(req.request.body).toEqual({ code: 'one-time' });
    req.flush(
      apiOk({
        accessToken: 'a',
        refreshToken: 'r',
        user: {
          id: 5,
          fullName: 'OAuth User',
          email: 'oauth@example.com',
          avatar: null,
          role: 'user',
        },
      }),
    );
    await harness.fixture.whenStable();

    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(true);
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('r');
    expect(TestBed.inject(ToastService).toasts()).toMatchObject([
      { type: 'success', key: 'auth.login_success' },
    ]);
    expect(navigate).toHaveBeenCalledWith('/', { replaceUrl: true });
    expect(router.url).toBe('/');
  });

  it('có trang đã nhớ: đổi mã xong về trang đó, chỉ dùng một lần', async () => {
    sessionStorage.setItem(OAUTH_RETURN_URL_KEY, '/posts/bai-1');
    await harness.navigateByUrl('/oauth/callback?code=one-time');
    http.expectOne('/api/v1/auth/oauth/exchange').flush(
      apiOk({
        accessToken: 'a',
        refreshToken: 'r',
        user: {
          id: 5,
          fullName: 'OAuth User',
          email: 'oauth@example.com',
          avatar: null,
          role: 'user',
        },
      }),
    );
    await harness.fixture.whenStable();
    expect(router.url).toBe('/posts/bai-1');
    expect(sessionStorage.getItem(OAUTH_RETURN_URL_KEY)).toBeNull();
  });

  it('lỗi OAuth: về /login vẫn giữ returnUrl', async () => {
    sessionStorage.setItem(OAUTH_RETURN_URL_KEY, '/posts/bai-1');
    await harness.navigateByUrl('/oauth/callback?error=OAUTH_FAILED');
    await harness.fixture.whenStable();
    expect(router.url).toBe(
      '/login?oauthError=OAUTH_FAILED&returnUrl=%2Fposts%2Fbai-1',
    );
  });

  it('có error từ backend: về /login?oauthError=<code>, không gọi API', async () => {
    await harness.navigateByUrl('/oauth/callback?error=OAUTH_NO_EMAIL');
    await harness.fixture.whenStable();
    http.expectNone('/api/v1/auth/oauth/exchange');
    expect(router.url).toBe('/login?oauthError=OAUTH_NO_EMAIL');
  });

  it('không có code lẫn error: về /login?oauthError=OAUTH_FAILED', async () => {
    await harness.navigateByUrl('/oauth/callback');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/login?oauthError=OAUTH_FAILED');
  });

  it('đổi mã lỗi (hết hạn, bị khóa): về /login với mã đó, không lưu phiên', async () => {
    await harness.navigateByUrl('/oauth/callback?code=used');
    http
      .expectOne('/api/v1/auth/oauth/exchange')
      .flush(apiFail('OAUTH_CODE_INVALID'), {
        status: 400,
        statusText: 'Bad Request',
      });
    await harness.fixture.whenStable();
    expect(router.url).toBe('/login?oauthError=OAUTH_CODE_INVALID');
    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);

    await harness.navigateByUrl('/oauth/callback?code=locked');
    http
      .expectOne('/api/v1/auth/oauth/exchange')
      .flush(apiFail('ACCOUNT_LOCKED'), {
        status: 403,
        statusText: 'Forbidden',
      });
    await harness.fixture.whenStable();
    expect(router.url).toBe('/login?oauthError=ACCOUNT_LOCKED');
  });
});
