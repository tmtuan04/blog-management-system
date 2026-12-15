import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { RoleCode } from '../../../core/models/auth-user.model';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
  setServerErrors,
} from '../../../shared/forms';
import { USER_NAME_MAX, USER_NAME_MIN, USER_ROLES } from './admin-users.models';
import { AdminUsersService } from './admin-users.service';

/** Câu dưới ô email khi email đã có tài khoản (409), giống màn đăng ký */
export const EMAIL_TAKEN_KEY = 'validation.email_taken';

/**
 * Modal tạo tài khoản (khối `user-form-dialog` của `html/admin/users.html`, UC14): họ tên, email,
 * mật khẩu tạm, vai trò. Ràng buộc giống `RegisterDto`. Tạo xong đóng modal và trả `AdminUser` mới;
 * trang danh sách báo toast và tải lại.
 */
@Component({
  selector: 'app-user-create-modal',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './user-create-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserCreateModalComponent {
  protected readonly modal = inject(NgbActiveModal);
  private readonly service = inject(AdminUsersService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly roles = USER_ROLES;
  protected readonly nameMax = USER_NAME_MAX;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    fullName: [
      '',
      [
        AppValidators.required,
        AppValidators.length(USER_NAME_MIN, USER_NAME_MAX),
      ],
    ],
    email: ['', [AppValidators.required, AppValidators.email]],
    password: ['', [AppValidators.required, AppValidators.password]],
    role: ['user' as RoleCode],
  });
  /** Trang danh sách đọc để chặn đóng modal khi đang gửi */
  readonly saving = signal(false);
  /** Lỗi chung trong modal (`.alert-inline`): 429, 403, lỗi 4xx không thuộc ô nào */
  protected readonly formError = signal<string | null>(null);

  protected submit(formElement: HTMLFormElement): void {
    if (this.saving() || !revealErrors(this.form, formElement)) return;
    const { fullName, email, password, role } = this.form.getRawValue();
    this.saving.set(true);
    this.formError.set(null);
    this.service
      .create({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (created) => this.modal.close(created),
        error: (err: unknown) => this.onError(err),
      });
  }

  private onError(err: unknown): void {
    // Lỗi mạng, 5xx: toast của errorInterceptor
    if (!isApiError(err) || err.status === 0 || err.status >= 500) return;
    // 400 `VALIDATION_ERROR` và 409 `CONFLICT` (email trùng) đều có `errors[]` theo field
    if (err.errors.length) {
      const { unmatched } = setServerErrors(this.form, err, {
        keys: err.code === 'CONFLICT' ? { email: EMAIL_TAKEN_KEY } : {},
      });
      if (!unmatched.length) return;
    }
    this.formError.set(errorKey(err.code));
  }
}
