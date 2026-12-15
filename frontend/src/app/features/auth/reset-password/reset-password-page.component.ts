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
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  controlVersion,
  revealErrors,
  setServerErrors,
  showsError,
} from '../../../shared/forms';
import { authFormErrorKey } from '../auth-form-error';

/**
 * Màn đặt mật khẩu mới `/reset-password?token=` (UC03 bước 4-5), markup theo `html/public/reset-password.html`.
 * Thiếu `token` trên URL hoặc backend trả 400 `RESET_TOKEN_INVALID` (sai, hết hạn 15 phút, đã dùng):
 * trạng thái "link hết hạn" kèm nút gửi lại yêu cầu. Thành công: toast rồi về `/login`
 * (backend đã thu hồi mọi refresh token của tài khoản).
 */
@Component({
  selector: 'app-reset-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './reset-password-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPageComponent {
  /** Từ link trong email (withComponentInputBinding) */
  readonly token = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Ràng buộc giống `ResetPasswordDto` (mật khẩu như UC01) */
  protected readonly form = inject(FormBuilder).nonNullable.group({
    password: ['', [AppValidators.required, AppValidators.password]],
    confirmPassword: [
      '',
      [AppValidators.required, AppValidators.matchField('password')],
    ],
  });
  protected readonly loading = signal(false);
  /** Lỗi không thuộc ô nào (429, mã lạ): `.alert-inline` trên form */
  protected readonly formError = signal<string | null>(null);
  /** Backend báo token không dùng được */
  private readonly tokenRejected = signal(false);
  protected readonly expired = computed(
    () => !this.token()?.trim() || this.tokenRejected(),
  );

  private readonly passwordVersion = controlVersion(
    () => this.form.controls.password,
  );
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

  protected submit(formElement: HTMLFormElement): void {
    const token = this.token()?.trim();
    if (!token || this.loading() || !revealErrors(this.form, formElement))
      return;
    const { password, confirmPassword } = this.form.getRawValue();
    this.loading.set(true);
    this.formError.set(null);

    this.auth
      .resetPassword({ token, password, confirmPassword })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('auth.reset_success');
          void this.router.navigateByUrl('/login');
        },
        error: (err: ApiError) => {
          if (err.code === 'RESET_TOKEN_INVALID') {
            this.tokenRejected.set(true);
            return;
          }
          if (err.errors.length) {
            const { unmatched } = setServerErrors(this.form, err);
            if (!unmatched.length) return;
          }
          this.formError.set(authFormErrorKey(err));
        },
      });
  }
}
