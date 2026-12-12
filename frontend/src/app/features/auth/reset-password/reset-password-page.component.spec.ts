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
import { API_INTERCEPTORS } from '../../../core/interceptors';
import { apiFail, apiOk } from '../../../core/testing/provide-api-testing';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { ResetPasswordPageComponent } from './reset-password-page.component';

@Component({
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BlankComponent {}

describe('ResetPasswordPageComponent', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'reset-password', component: ResetPasswordPageComponent },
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

  afterEach(() => http.verify());

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const text = (selector: string) =>
    el().querySelector(selector)?.textContent?.trim() ?? null;
  const feedback = () =>
    Array.from(el().querySelectorAll('.invalid-feedback')).map((e) =>
      e.textContent?.trim(),
    );

  async function fillAndSubmit(
    password: string,
    confirmPassword = password,
  ): Promise<void> {
    for (const [id, value] of [
      ['#resetPassword', password],
      ['#resetPasswordConfirm', confirmPassword],
    ]) {
      const input = el().querySelector<HTMLInputElement>(id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    el()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  }

  function expectExpiredState(): void {
    expect(el().querySelector('form')).toBeNull();
    expect(text('.alert-inline')).toBe('auth.error.reset_token_invalid');
    expect(el().querySelector('a.btn-primary')!.getAttribute('href')).toBe(
      '/forgot-password',
    );
  }

  it('thiếu token trên URL: trạng thái link hết hạn, không có form', async () => {
    await harness.navigateByUrl('/reset-password');
    expectExpiredState();
  });

  it('mật khẩu yếu, xác nhận không khớp: lỗi dưới ô, ẩn gợi ý, không gọi API', async () => {
    await harness.navigateByUrl('/reset-password?token=abc');
    expect(text('#resetPasswordHint')).toBe('auth.password_hint');
    await fillAndSubmit('matkhau', 'matkhau1');
    expect(feedback()).toEqual([
      'validation.password_weak',
      'validation.password_mismatch',
    ]);
    expect(el().querySelector('#resetPasswordHint')).toBeNull();
    http.expectNone('/api/v1/auth/reset-password');
  });

  it('thành công: gửi token và mật khẩu, toast, về /login', async () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    await harness.navigateByUrl('/reset-password?token=abc');
    await fillAndSubmit('NewPass123');

    const req = http.expectOne('/api/v1/auth/reset-password');
    expect(req.request.body).toEqual({
      token: 'abc',
      password: 'NewPass123',
      confirmPassword: 'NewPass123',
    });
    expect(
      el().querySelector<HTMLButtonElement>('button[type=submit]')!.textContent,
    ).toContain('auth.saving_password');
    req.flush(apiOk(null));
    await harness.fixture.whenStable();

    expect(toast).toHaveBeenCalledWith('auth.reset_success');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('RESET_TOKEN_INVALID: chuyển sang trạng thái link hết hạn', async () => {
    await harness.navigateByUrl('/reset-password?token=het-han');
    await fillAndSubmit('NewPass123');
    http
      .expectOne('/api/v1/auth/reset-password')
      .flush(apiFail('RESET_TOKEN_INVALID'), {
        status: 400,
        statusText: 'Bad Request',
      });
    await harness.fixture.whenStable();
    expectExpiredState();
    expect(TestBed.inject(Router).url).toBe('/reset-password?token=het-han');
  });

  it('429: thông báo chung trên form', async () => {
    await harness.navigateByUrl('/reset-password?token=abc');
    await fillAndSubmit('NewPass123');
    http
      .expectOne('/api/v1/auth/reset-password')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    await harness.fixture.whenStable();
    expect(text('.alert-inline')).toBe('error.too_many_requests');
    expect(el().querySelector('form')).not.toBeNull();
  });
});
