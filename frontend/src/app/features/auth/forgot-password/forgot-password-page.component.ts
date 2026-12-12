import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ApiError } from '../../../core/api';
import { AuthService } from '../../../core/auth/auth.service';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
  setServerErrors,
} from '../../../shared/forms';
import { authFormErrorKey } from '../auth-form-error';

/**
 * Màn quên mật khẩu `/forgot-password` (UC03 bước 1-2), markup theo `html/public/forgot-password.html`.
 * Backend luôn trả 200 với cùng một message, có email hay không: màn chỉ có một trạng thái "đã gửi"
 * với câu "Nếu email ... tồn tại", không lộ email nào đã đăng ký. Giới hạn 3 lần / 15 phút / IP → 429.
 */
@Component({
  selector: 'app-forgot-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './forgot-password-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPageComponent {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [AppValidators.required, AppValidators.email]],
  });
  protected readonly loading = signal(false);
  /** Lỗi không thuộc ô nào (429, mã lạ): `.alert-inline` trên form */
  protected readonly formError = signal<string | null>(null);
  /** Email vừa gửi; có giá trị thì hiện trạng thái "Kiểm tra hộp thư" */
  protected readonly sentTo = signal<string | null>(null);

  protected submit(formElement: HTMLFormElement): void {
    if (this.loading() || !revealErrors(this.form, formElement)) return;
    const email = this.form.controls.email.value.trim();
    this.loading.set(true);
    this.formError.set(null);

    this.auth
      .forgotPassword(email)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.sentTo.set(email),
        error: (err: ApiError) => {
          if (err.errors.length) {
            const { unmatched } = setServerErrors(this.form, err);
            if (!unmatched.length) return;
          }
          this.formError.set(authFormErrorKey(err));
        },
      });
  }

  /** "gửi lại": về form, giữ email đã nhập để gửi lại ngay */
  protected resend(): void {
    this.sentTo.set(null);
  }
}
