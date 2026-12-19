import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ApiError } from '../../../core/api';
import { AuthService } from '../../../core/auth/auth.service';
import {
  rememberOauthReturnUrl,
  returnUrlParams,
} from '../../../core/auth/return-url';
import { authFormErrorKey } from '../auth-form-error';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  ServerFieldError,
  controlVersion,
  revealErrors,
  setServerErrors,
  showsError,
} from '../../../shared/forms';
import { environment } from '../../../../environments/environment';

/** Câu dưới ô email khi email đã có tài khoản (409), kèm link "Đăng nhập?" như phase 2 */
export const EMAIL_TAKEN_KEY = 'validation.email_taken';

/**
 * Màn đăng ký `/register` (UC01), markup theo `html/public/register.html`, cách làm theo màn mẫu `/login`.
 * Backend chỉ trả người dùng, không trả token: đăng ký xong chuyển `/login?registered=1`,
 * màn đăng nhập hiện "Đăng ký thành công" (docs/phase-4-frontend.md mục 4.2).
 */
@Component({
  selector: 'app-register-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './register-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPageComponent {
  /** Đăng nhập xong quay về đây, chuyển tiếp sang `/login` */
  readonly returnUrl = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly oauthGoogle = `${environment.apiBase}/auth/google`;
  protected readonly oauthGithub = `${environment.apiBase}/auth/github`;

  /** Giữ `returnUrl` khi chuyển qua lại giữa đăng nhập và đăng ký */
  protected readonly returnParams = computed(() =>
    returnUrlParams(this.returnUrl()),
  );

  /** Ràng buộc giống `RegisterDto` của backend */
  protected readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', [AppValidators.required, AppValidators.length(2, 150)]],
    email: ['', [AppValidators.required, AppValidators.email]],
    password: ['', [AppValidators.required, AppValidators.password]],
    confirmPassword: [
      '',
      [AppValidators.required, AppValidators.matchField('password')],
    ],
  });
  protected readonly loading = signal(false);
  /** Lỗi không thuộc ô nào (429, mã lạ): `.alert-inline` trên form */
  protected readonly formError = signal<string | null>(null);

  private readonly emailVersion = controlVersion(
    () => this.form.controls.email,
  );
  private readonly passwordVersion = controlVersion(
    () => this.form.controls.password,
  );

  /** Email đã có tài khoản: thay field-error bằng câu có link "Đăng nhập?" */
  protected readonly emailTaken = computed(() => {
    this.emailVersion();
    const email = this.form.controls.email;
    const server = email.errors?.['server'] as ServerFieldError | undefined;
    return showsError(email) && server?.key === EMAIL_TAKEN_KEY;
  });
  /** Gợi ý "Ít nhất 8 ký tự..." chỉ hiện khi ô mật khẩu không có lỗi, như phase 2 */
  protected readonly showPasswordHint = computed(() => {
    this.passwordVersion();
    return !showsError(this.form.controls.password);
  });

  constructor() {
    // Đổi mật khẩu thì kiểm tra lại ô xác nhận (matchField chỉ chạy khi chính ô đó đổi)
    this.form.controls.password.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() =>
        this.form.controls.confirmPassword.updateValueAndValidity(),
      );
  }

  /** Bấm nút Google / GitHub: nhớ trang cần quay về, `/oauth/callback` đọc lại */
  protected rememberReturnUrl(): void {
    rememberOauthReturnUrl(this.returnUrl());
  }

  protected submit(formElement: HTMLFormElement): void {
    if (this.loading() || !revealErrors(this.form, formElement)) return;
    const { fullName, email, password, confirmPassword } =
      this.form.getRawValue();
    this.loading.set(true);
    this.formError.set(null);

    this.auth
      .register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () =>
          void this.router.navigate(['/login'], {
            queryParams: { registered: 1, ...this.returnParams() },
          }),
        error: (err: ApiError) => {
          // 400 `VALIDATION_ERROR` và 409 `CONFLICT` (email trùng) đều có `errors[]` theo field
          if (err.errors.length) {
            const { unmatched } = setServerErrors(this.form, err, {
              keys: err.code === 'CONFLICT' ? { email: EMAIL_TAKEN_KEY } : {},
            });
            if (!unmatched.length) return;
          }
          this.formError.set(authFormErrorKey(err));
        },
      });
  }
}
