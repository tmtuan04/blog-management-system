import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { API_INTERCEPTORS } from '../../../core/interceptors';
import { apiFail, apiOk } from '../../../core/testing/provide-api-testing';
import { ForgotPasswordPageComponent } from './forgot-password-page.component';

describe('ForgotPasswordPageComponent', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'forgot-password', component: ForgotPasswordPageComponent },
        ]),
        provideHttpClient(withInterceptors(API_INTERCEPTORS)),
        provideHttpClientTesting(),
        provideTranslateService(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/forgot-password');
  });

  afterEach(() => http.verify());

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const text = (selector: string) =>
    el().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ??
    null;

  async function submit(email: string): Promise<void> {
    const input = el().querySelector<HTMLInputElement>('#forgotEmail')!;
    input.value = email;
    input.dispatchEvent(new Event('input'));
    el()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  }

  it('email trống, sai định dạng: lỗi dưới ô, không gọi API', async () => {
    await submit('');
    expect(text('.invalid-feedback')).toBe('validation.required');
    await submit('owner@');
    expect(text('.invalid-feedback')).toBe('validation.email');
    http.expectNone('/api/v1/auth/forgot-password');
  });

  it('gửi xong: trạng thái "Kiểm tra hộp thư" có email đã trim, link về đăng nhập', async () => {
    await submit('  owner1@blog.local ');
    const req = http.expectOne('/api/v1/auth/forgot-password');
    expect(req.request.body).toEqual({ email: 'owner1@blog.local' });
    const button = el().querySelector<HTMLButtonElement>(
      'button[type=submit]',
    )!;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('auth.sending_link');

    req.flush(apiOk(null));
    await harness.fixture.whenStable();

    expect(el().querySelector('form')).toBeNull();
    expect(text('h1')).toBe('auth.check_inbox');
    expect(text('.auth-card__lead')).toBe(
      'auth.reset_sent_prefix owner1@blog.local auth.reset_sent_suffix',
    );
    expect(
      el().querySelector('.btn-outline-secondary')!.getAttribute('href'),
    ).toBe('/login');
  });

  it('"gửi lại": về form, giữ email đã nhập', async () => {
    await submit('owner1@blog.local');
    http.expectOne('/api/v1/auth/forgot-password').flush(apiOk(null));
    await harness.fixture.whenStable();

    el().querySelector<HTMLAnchorElement>('.auth-card__legal a')!.click();
    await harness.fixture.whenStable();
    expect(text('h1')).toBe('auth.forgot_title');
    expect(el().querySelector<HTMLInputElement>('#forgotEmail')!.value).toBe(
      'owner1@blog.local',
    );
  });

  it('429: thông báo chung trên form, vẫn ở form', async () => {
    await submit('owner1@blog.local');
    http
      .expectOne('/api/v1/auth/forgot-password')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    await harness.fixture.whenStable();
    expect(text('.alert-inline')).toBe('error.too_many_requests');
    expect(el().querySelector('form')).not.toBeNull();
  });
});
