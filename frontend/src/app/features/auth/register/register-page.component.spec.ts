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
import { API_INTERCEPTORS } from '../../../core/interceptors';
import { apiFail, apiOk } from '../../../core/testing/provide-api-testing';
import { RegisterPageComponent } from './register-page.component';

@Component({
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BlankComponent {}

interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const VALID: RegisterInput = {
  fullName: 'Hoàng Văn Long',
  email: 'long@blog.local',
  password: 'Password123',
  confirmPassword: 'Password123',
};

const INPUT_IDS: Record<keyof RegisterInput, string> = {
  fullName: '#regName',
  email: '#regEmail',
  password: '#regPassword',
  confirmPassword: '#regPasswordConfirm',
};

describe('RegisterPageComponent', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'register', component: RegisterPageComponent },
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
    await harness.navigateByUrl('/register');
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
  const submitButton = () =>
    el().querySelector<HTMLButtonElement>('button[type=submit]')!;

  function type(field: keyof RegisterInput, value: string): void {
    const input = el().querySelector<HTMLInputElement>(INPUT_IDS[field])!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(): Promise<void> {
    el()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
  }

  async function fillAndSubmit(values: Partial<RegisterInput>): Promise<void> {
    for (const [field, value] of Object.entries({ ...VALID, ...values })) {
      type(field as keyof RegisterInput, value);
    }
    await submit();
  }

  it('form trống: lỗi dưới 4 ô, focus ô họ tên, không gọi API', async () => {
    await submit();
    expect(feedback()).toEqual([
      'validation.required',
      'validation.required',
      'validation.required',
      'validation.required',
    ]);
    expect(document.activeElement?.id).toBe('regName');
    http.expectNone('/api/v1/auth/register');
  });

  it('ràng buộc UC01: tên 2-150 ký tự, email, mật khẩu có chữ và số, xác nhận khớp', async () => {
    await fillAndSubmit({
      fullName: ' A ',
      email: 'long@',
      password: 'matkhau',
      confirmPassword: 'matkhau1',
    });
    expect(feedback()).toEqual([
      'validation.full_name',
      'validation.email',
      'validation.password_weak',
      'validation.password_mismatch',
    ]);
    http.expectNone('/api/v1/auth/register');
  });

  it('gợi ý mật khẩu: hiện khi ô không lỗi, ẩn khi có lỗi', async () => {
    const hint = () => el().querySelector('#regPasswordHint');
    expect(hint()?.textContent?.trim()).toBe('auth.password_hint');
    await fillAndSubmit({ password: 'ngan' });
    expect(hint()).toBeNull();
  });

  it('đổi mật khẩu thì kiểm tra lại ô xác nhận', async () => {
    await fillAndSubmit({ confirmPassword: 'Password124' });
    expect(feedback()).toEqual(['validation.password_mismatch']);

    type('password', 'Password124');
    await harness.fixture.whenStable();
    expect(feedback()).toEqual([]);
    await submit();
    http.expectOne('/api/v1/auth/register').flush(apiOk({}), {
      status: 201,
      statusText: 'Created',
    });
  });

  it('thành công: gửi tên và email đã trim, không lưu phiên, về /login?registered=1', async () => {
    await fillAndSubmit({
      fullName: '  Hoàng Văn Long ',
      email: ' long@blog.local ',
    });

    const req = http.expectOne('/api/v1/auth/register');
    expect(req.request.body).toEqual(VALID);
    expect(submitButton().disabled).toBe(true);
    expect(submitButton().textContent).toContain('auth.registering');

    req.flush(
      apiOk({
        id: 9,
        fullName: VALID.fullName,
        email: VALID.email,
        avatar: null,
        role: 'user',
      }),
      { status: 201, statusText: 'Created' },
    );
    await harness.fixture.whenStable();
    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login?registered=1');
  });

  it('có returnUrl: link Đăng nhập và chuyển trang sau đăng ký đều giữ lại', async () => {
    await harness.navigateByUrl('/register?returnUrl=%2Fposts%2Fbai-1');
    expect(
      el().querySelector('.auth-card__switch a')!.getAttribute('href'),
    ).toBe('/login?returnUrl=%2Fposts%2Fbai-1');
    await fillAndSubmit({});
    http.expectOne('/api/v1/auth/register').flush(apiOk({}), {
      status: 201,
      statusText: 'Created',
    });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(
      '/login?registered=1&returnUrl=%2Fposts%2Fbai-1',
    );
  });

  it('409 email trùng: câu "đã được đăng ký" kèm link Đăng nhập dưới ô email, không có thông báo chung', async () => {
    await fillAndSubmit({});
    http
      .expectOne('/api/v1/auth/register')
      .flush(
        apiFail('CONFLICT', 'Email này đã được đăng ký.', [
          { field: 'email', message: 'Email này đã được đăng ký.' },
        ]),
        { status: 409, statusText: 'Conflict' },
      );
    await harness.fixture.whenStable();

    const emailError = el().querySelector('#regEmailError')!;
    expect(emailError.textContent?.trim()).toBe(
      'validation.email_taken auth.login_question',
    );
    expect(emailError.querySelector('a')!.getAttribute('href')).toBe('/login');
    expect(alertText()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/register');
    expect(submitButton().disabled).toBe(false);

    // Sửa email thì lỗi server mất
    type('email', 'khac@blog.local');
    await harness.fixture.whenStable();
    expect(feedback()).toEqual([]);
  });

  it('400 có errors[]: câu của backend dưới đúng ô', async () => {
    await fillAndSubmit({});
    http
      .expectOne('/api/v1/auth/register')
      .flush(
        apiFail('VALIDATION_ERROR', 'x', [
          { field: 'fullName', message: 'Họ tên không hợp lệ.' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );
    await harness.fixture.whenStable();
    expect(feedback()).toEqual(['Họ tên không hợp lệ.']);
    expect(alertText()).toBeNull();
  });

  it('429: thông báo chung trên form; gửi lại thì xóa thông báo cũ', async () => {
    await fillAndSubmit({});
    http
      .expectOne('/api/v1/auth/register')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    await harness.fixture.whenStable();
    expect(alertText()).toBe('error.too_many_requests');
    expect(el().querySelector('.alert-inline')!.getAttribute('role')).toBe(
      'alert',
    );

    await submit();
    expect(alertText()).toBeNull();
    http
      .expectOne('/api/v1/auth/register')
      .flush(apiOk({}), { status: 201, statusText: 'Created' });
  });

  it('nút OAuth là link thật tới backend; câu "Đã có tài khoản? Đăng nhập" và dòng chính sách có dấu cách', () => {
    const hrefs = Array.from(el().querySelectorAll('.auth-card__oauth a')).map(
      (a) => a.getAttribute('href'),
    );
    expect(hrefs).toEqual(['/api/v1/auth/google', '/api/v1/auth/github']);
    expect(el().querySelector('.auth-card__switch')!.textContent!.trim()).toBe(
      'auth.have_account auth.login',
    );
    const legal = el().querySelector('.auth-card__legal')!;
    expect(legal.textContent!.trim()).toBe(
      'auth.legal_prefix footer.privacy auth.legal_suffix',
    );
    expect(legal.querySelector('a')!.getAttribute('href')).toBe(
      '/pages/privacy',
    );
  });
});
