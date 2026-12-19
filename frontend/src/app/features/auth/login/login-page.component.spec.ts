import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router, withComponentInputBinding } from '@angular/router';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { ApiError } from '../../../core/api';
import { AuthService } from '../../../core/auth/auth.service';
import {
  OAUTH_RETURN_URL_KEY,
  safeReturnUrl,
} from '../../../core/auth/return-url';
import { API_INTERCEPTORS } from '../../../core/interceptors';
import { apiFail, apiOk } from '../../../core/testing/provide-api-testing';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  LoginPageComponent,
  noticeFromError,
  noticeFromQuery,
} from './login-page.component';

const err = (
  status: number,
  code: ApiError['code'],
  errors: ApiError['errors'] = [],
): ApiError => ({
  status,
  code,
  message: 'x',
  errors,
});

describe('safeReturnUrl', () => {
  it('giữ đường dẫn trong app, cả query string', () => {
    expect(safeReturnUrl('/admin/posts?status=draft&page=2')).toBe(
      '/admin/posts?status=draft&page=2',
    );
  });

  it('URL ngoài, rỗng, /login thì về /', () => {
    for (const bad of [
      undefined,
      '',
      'https://evil.com',
      '//evil.com',
      '/\\evil.com',
      'javascript:alert(1)',
      '/login',
      '/login?returnUrl=/x',
    ]) {
      expect(safeReturnUrl(bad)).toBe('/');
    }
    expect(safeReturnUrl('/login-help')).toBe('/login-help');
  });
});

describe('noticeFromQuery', () => {
  it('sessionError, oauthError theo error.<code>; ACCOUNT_LOCKED có icon khóa', () => {
    expect(noticeFromQuery({ sessionError: 'TOKEN_EXPIRED' })).toEqual({
      key: 'error.token_expired',
      icon: 'bi-exclamation-circle',
    });
    expect(noticeFromQuery({ oauthError: 'OAUTH_NO_EMAIL' })?.key).toBe(
      'error.oauth_no_email',
    );
    expect(noticeFromQuery({ sessionError: 'ACCOUNT_LOCKED' })?.icon).toBe(
      'bi-lock',
    );
  });

  it('registered=1: thông báo thành công; lỗi được ưu tiên hơn', () => {
    expect(noticeFromQuery({ registered: '1' })).toMatchObject({
      key: 'auth.register_success',
      success: true,
    });
    expect(
      noticeFromQuery({ registered: '1', sessionError: 'UNAUTHORIZED' })?.key,
    ).toBe('error.unauthorized');
  });

  it('mã lạ trên URL thì bỏ qua', () => {
    expect(
      noticeFromQuery({
        sessionError: 'CATEGORY_IN_USE',
        oauthError: '<b>x</b>',
      }),
    ).toBeNull();
    expect(noticeFromQuery({})).toBeNull();
  });
});

describe('noticeFromError', () => {
  it('sai thông tin, bị khóa, 429 theo câu auth.error.* của phase 2', () => {
    expect(noticeFromError(err(401, 'INVALID_CREDENTIALS'))?.key).toBe(
      'auth.error.invalid_credentials',
    );
    expect(noticeFromError(err(403, 'ACCOUNT_LOCKED'))).toEqual({
      key: 'auth.error.account_locked',
      icon: 'bi-lock',
    });
    expect(noticeFromError(err(429, 'TOO_MANY_REQUESTS'))?.key).toBe(
      'auth.error.too_many_attempts',
    );
  });

  it('lỗi mạng, 5xx: không hiện trên form (đã có toast)', () => {
    expect(noticeFromError(err(0, 'NETWORK_ERROR'))).toBeNull();
    expect(noticeFromError(err(500, 'INTERNAL_ERROR'))).toBeNull();
  });
});

@Component({
  template: 'home',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BlankComponent {}

describe('LoginPageComponent', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'login', component: LoginPageComponent },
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
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const alertText = () =>
    el().querySelector('.alert-inline')?.textContent?.trim() ?? null;
  const feedback = () =>
    Array.from(el().querySelectorAll('.invalid-feedback')).map((e) =>
      e.textContent?.trim(),
    );

  async function fillAndSubmit(email: string, password: string): Promise<void> {
    const emailInput = el().querySelector<HTMLInputElement>('#authEmail')!;
    const passwordInput =
      el().querySelector<HTMLInputElement>('#authPassword')!;
    emailInput.value = email;
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = password;
    passwordInput.dispatchEvent(new Event('input'));
    el()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  }

  function respond(body: object, status = 200): void {
    const req = http.expectOne('/api/v1/auth/login');
    if (status === 200) req.flush(body);
    else req.flush(body, { status, statusText: 'x' });
  }

  it('form trống: lỗi dưới ô, focus ô đầu, không gọi API', async () => {
    await harness.navigateByUrl('/login');
    await fillAndSubmit('', '');
    expect(feedback()).toEqual(['validation.required', 'validation.required']);
    expect(document.activeElement?.id).toBe('authEmail');
    http.expectNone('/api/v1/auth/login');
  });

  it('email sai định dạng: validation.email', async () => {
    await harness.navigateByUrl('/login');
    await fillAndSubmit('an@', 'Password123');
    expect(feedback()).toEqual(['validation.email']);
  });

  it('thành công: gửi email đã trim, lưu phiên, toast, về returnUrl', async () => {
    await harness.navigateByUrl('/login?returnUrl=%2Fadmin%2Fposts%3Fpage%3D2');
    await fillAndSubmit('  owner1@blog.local ', 'Password123');

    const req = http.expectOne('/api/v1/auth/login');
    expect(req.request.body).toEqual({
      email: 'owner1@blog.local',
      password: 'Password123',
    });
    // Đang gửi: nút khóa, chữ loading
    const button = el().querySelector<HTMLButtonElement>(
      'button[type=submit]',
    )!;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('auth.logging_in');

    req.flush(
      apiOk({
        accessToken: 'a',
        refreshToken: 'r',
        user: {
          id: 2,
          fullName: 'Nguyễn Văn An',
          email: 'owner1@blog.local',
          avatar: null,
          role: 'blog_owner',
        },
      }),
    );
    await harness.fixture.whenStable();
    expect(TestBed.inject(AuthService).role()).toBe('blog_owner');
    expect(TestBed.inject(ToastService).toasts()).toMatchObject([
      { type: 'success', key: 'auth.login_success' },
    ]);
    expect(TestBed.inject(Router).url).toBe('/admin/posts?page=2');
  });

  it('returnUrl ra ngoài app: về /', async () => {
    await harness.navigateByUrl('/login?returnUrl=%2F%2Fevil.com');
    await fillAndSubmit('a@b.com', 'x');
    respond(
      apiOk({
        accessToken: 'a',
        refreshToken: 'r',
        user: {
          id: 1,
          fullName: 'A',
          email: 'a@b.com',
          avatar: null,
          role: 'user',
        },
      }),
    );
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('có returnUrl: link Đăng ký giữ lại, nút OAuth nhớ vào sessionStorage', async () => {
    const clickGoogle = () => {
      const link = el().querySelector('.auth-card__oauth a')!;
      // jsdom không chuyển trang được
      link.addEventListener('click', (e) => e.preventDefault(), { once: true });
      link.dispatchEvent(new MouseEvent('click', { cancelable: true }));
    };
    await harness.navigateByUrl('/login?returnUrl=%2Fposts%2Fbai-1');
    expect(
      el().querySelector('.auth-card__switch a')!.getAttribute('href'),
    ).toBe('/register?returnUrl=%2Fposts%2Fbai-1');
    clickGoogle();
    expect(sessionStorage.getItem(OAUTH_RETURN_URL_KEY)).toBe('/posts/bai-1');

    // Lần sau không có returnUrl: xóa giá trị cũ
    await harness.navigateByUrl('/login');
    clickGoogle();
    expect(sessionStorage.getItem(OAUTH_RETURN_URL_KEY)).toBeNull();
  });

  it('sai thông tin: một câu chung, không chuyển trang, nút mở lại', async () => {
    await harness.navigateByUrl('/login');
    await fillAndSubmit('a@b.com', 'wrong');
    respond(apiFail('INVALID_CREDENTIALS'), 401);
    await harness.fixture.whenStable();
    expect(alertText()).toBe('auth.error.invalid_credentials');
    expect(el().querySelector('.alert-inline')!.getAttribute('role')).toBe(
      'alert',
    );
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(
      el().querySelector<HTMLButtonElement>('button[type=submit]')!.disabled,
    ).toBe(false);
  });

  it('bị khóa, 429: câu riêng', async () => {
    await harness.navigateByUrl('/login');
    await fillAndSubmit('a@b.com', 'x');
    respond(apiFail('ACCOUNT_LOCKED'), 403);
    await harness.fixture.whenStable();
    expect(alertText()).toBe('auth.error.account_locked');
    expect(el().querySelector('.alert-inline i')!.className).toContain(
      'bi-lock',
    );

    el()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
    respond(apiFail('TOO_MANY_REQUESTS'), 429);
    await harness.fixture.whenStable();
    expect(alertText()).toBe('auth.error.too_many_attempts');
  });

  it('400 có errors[]: lỗi dưới đúng ô, không có thông báo chung', async () => {
    await harness.navigateByUrl('/login');
    await fillAndSubmit('a@b.com', 'x');
    respond(
      apiFail('VALIDATION_ERROR', 'x', [
        { field: 'email', message: 'Email không hợp lệ.' },
      ]),
      400,
    );
    await harness.fixture.whenStable();
    expect(feedback()).toEqual(['Email không hợp lệ.']);
    expect(alertText()).toBeNull();
  });

  it('thông báo theo URL: đăng ký thành công; hết phiên; gửi form thì thay bằng kết quả mới', async () => {
    await harness.navigateByUrl('/login?registered=1');
    expect(alertText()).toBe('auth.register_success');
    expect(el().querySelector('.alert-inline')!.classList).toContain(
      'alert-inline--success',
    );

    await harness.navigateByUrl(
      '/login?sessionError=TOKEN_EXPIRED&returnUrl=%2Fprofile',
    );
    expect(alertText()).toBe('error.token_expired');

    await fillAndSubmit('a@b.com', 'x');
    expect(alertText()).toBeNull();
    respond(apiFail('INVALID_CREDENTIALS'), 401);
    await harness.fixture.whenStable();
    expect(alertText()).toBe('auth.error.invalid_credentials');
  });

  it('nút OAuth là link thật tới backend; "Chưa có tài khoản? Đăng ký" có dấu cách', async () => {
    await harness.navigateByUrl('/login');
    const hrefs = Array.from(el().querySelectorAll('.auth-card__oauth a')).map(
      (a) => a.getAttribute('href'),
    );
    expect(hrefs).toEqual(['/api/v1/auth/google', '/api/v1/auth/github']);
    expect(el().querySelector('.auth-card__switch')!.textContent!.trim()).toBe(
      'auth.no_account auth.register',
    );
  });
});
