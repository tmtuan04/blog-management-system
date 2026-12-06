import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ApiError } from '../../core/api';
import { AuthService } from '../../core/auth/auth.service';
import { errorKey } from '../../core/i18n/error-key';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { SubmitButtonComponent } from '../../shared/components/submit-button/submit-button.component';
import { ToastService } from '../../shared/components/toast/toast.service';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
  setServerErrors,
} from '../../shared/forms';
import { Profile } from './profile.models';
import { ProfileService } from './profile.service';

/** UC12: jpg, png, webp, tối đa 2MB. Backend kiểm tra lại (kể cả nội dung file) */
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** Lỗi chọn ảnh, hiện ở `.profile__avatar-error` */
export interface AvatarError {
  key: string;
  params: Record<string, unknown>;
}

/** Kiểm tra ảnh trước khi upload. `null`: hợp lệ */
export function checkAvatar(file: File): AvatarError | null {
  if (!AVATAR_TYPES.includes(file.type)) {
    return { key: 'validation.avatar_invalid', params: { file: file.name } };
  }
  if (file.size > AVATAR_MAX_BYTES) {
    const size = `${(file.size / 1024 / 1024).toFixed(1)}MB`;
    return {
      key: 'validation.image_too_large',
      params: { file: file.name, size },
    };
  }
  return null;
}

/**
 * Màn hồ sơ cá nhân `/profile` (UC12, docs/phase-4-frontend.md mục 4.2), markup theo `html/public/profile.html`.
 * Route có authGuard: chưa đăng nhập thì về `/login?returnUrl=/profile`.
 *
 * Ba việc độc lập, mỗi việc có trạng thái gửi riêng: sửa họ tên, đổi avatar (chọn là upload ngay),
 * đổi mật khẩu. Đổi tên, avatar thì cập nhật `AuthService.user` để header đổi theo.
 */
@Component({
  selector: 'app-profile-page',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AvatarComponent,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './profile-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  private readonly profileService = inject(ProfileService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;

  /** `null`: chưa tải xong (hoặc tải lỗi) */
  protected readonly profile = signal<Profile | null>(null);
  protected readonly loading = signal(true);
  /** Key dịch tên vai trò, `''` khi chưa có dữ liệu (pipe translate trả nguyên chuỗi rỗng) */
  protected readonly roleKey = computed(() => {
    const role = this.profile()?.role;
    return role ? `role.${role}` : '';
  });
  /** Tài khoản OAuth chưa có mật khẩu: ẩn ô mật khẩu hiện tại, nút thành "Đặt mật khẩu" */
  protected readonly noPassword = computed(
    () => this.profile()?.hasPassword === false,
  );

  /** Thông báo "Đã lưu thay đổi" ở đầu trang, sau khi lưu họ tên hoặc avatar */
  protected readonly saved = signal(false);

  // --- Họ tên (bước 5) ---
  protected readonly infoForm = this.fb.group({
    fullName: ['', [AppValidators.required, AppValidators.length(2, 150)]],
  });
  protected readonly savingInfo = signal(false);

  // --- Avatar (bước 6) ---
  protected readonly uploading = signal(false);
  protected readonly avatarError = signal<AvatarError | null>(null);

  // --- Mật khẩu (bước 7) ---
  protected readonly passwordForm = this.fb.group({
    currentPassword: ['', AppValidators.required],
    newPassword: ['', [AppValidators.required, AppValidators.password]],
    confirmPassword: [
      '',
      [AppValidators.required, AppValidators.matchField('newPassword')],
    ],
  });
  protected readonly savingPassword = signal(false);

  constructor() {
    this.load();
    // Đổi mật khẩu mới thì kiểm tra lại ô xác nhận (matchField chỉ chạy khi chính ô đó đổi)
    this.passwordForm.controls.newPassword.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() =>
        this.passwordForm.controls.confirmPassword.updateValueAndValidity(),
      );
  }

  protected saveInfo(formElement: HTMLFormElement): void {
    if (this.savingInfo() || !revealErrors(this.infoForm, formElement)) return;
    this.savingInfo.set(true);
    this.saved.set(false);

    const fullName = this.infoForm.controls.fullName.value.trim();
    this.profileService
      .update(fullName)
      .pipe(
        finalize(() => this.savingInfo.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (profile) => {
          this.setProfile(profile);
          this.auth.updateUser({ fullName: profile.fullName });
          this.saved.set(true);
        },
        error: (err: ApiError) => this.handleFormError(this.infoForm, err),
      });
  }

  /** Chọn ảnh là upload ngay, không cần bấm lưu */
  protected onAvatarSelected(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // Xóa lựa chọn để chọn lại đúng file vừa chọn vẫn bắn sự kiện change
    input.value = '';
    if (!file || this.uploading()) return;

    this.saved.set(false);
    const error = checkAvatar(file);
    this.avatarError.set(error);
    if (error) return;

    this.uploading.set(true);
    this.profileService
      .uploadAvatar(file)
      .pipe(
        finalize(() => this.uploading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ path }) => {
          this.profile.update((p) => (p ? { ...p, avatar: path } : p));
          this.auth.updateUser({ avatar: path });
          this.saved.set(true);
        },
        error: (err: ApiError) => {
          if (err.status === 0 || err.status >= 500) return; // interceptor đã hiện toast
          // 400 field `file`: backend thấy sai định dạng, quá 2MB hoặc nội dung không phải ảnh
          this.avatarError.set(
            err.code === 'VALIDATION_ERROR'
              ? {
                  key: 'validation.avatar_invalid',
                  params: { file: file.name },
                }
              : { key: errorKey(err.code), params: {} },
          );
        },
      });
  }

  protected changePassword(formElement: HTMLFormElement): void {
    if (this.savingPassword() || !revealErrors(this.passwordForm, formElement))
      return;
    this.savingPassword.set(true);

    const { currentPassword, newPassword, confirmPassword } =
      this.passwordForm.getRawValue();
    // Tài khoản chưa có mật khẩu: không gửi currentPassword
    const body = this.noPassword()
      ? { newPassword, confirmPassword }
      : { currentPassword, newPassword, confirmPassword };

    this.profileService
      .changePassword(body)
      .pipe(
        finalize(() => this.savingPassword.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          // Backend đã thu hồi mọi refresh token: phiên này không dùng tiếp được, đăng nhập lại
          this.toast.success('profile.password_changed');
          this.auth.clearSession();
          void this.router.navigateByUrl('/login');
        },
        error: (err: ApiError) =>
          this.handleFormError(this.passwordForm, err, {
            currentPassword: 'validation.current_password_wrong',
          }),
      });
  }

  private load(): void {
    this.profileService
      .get()
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (profile) => this.setProfile(profile),
        // Lỗi mạng, 5xx: errorInterceptor đã hiện toast. 401, 403 ACCOUNT_LOCKED: interceptor đã chuyển /login.
        // Vẫn phải có hàm error, không thì RxJS ném lỗi ra console.
        error: () => undefined,
      });
  }

  private setProfile(profile: Profile): void {
    this.profile.set(profile);
    this.infoForm.setValue({ fullName: profile.fullName });
    // Ô mật khẩu hiện tại bị ẩn thì tắt luôn validator của nó (control disabled không tính vào form.valid)
    const current = this.passwordForm.controls.currentPassword;
    if (profile.hasPassword) current.enable();
    else current.disable();
  }

  /**
   * Lỗi khi gửi form. Mạng, 5xx: interceptor đã hiện toast. 400 có `errors[]`: hiện dưới ô.
   * Còn lại (429, mã nghiệp vụ, lỗi field không có ô): toast theo `code`.
   */
  private handleFormError(
    form: FormGroup,
    err: ApiError,
    keys?: Record<string, string>,
  ): void {
    if (err.status === 0 || err.status >= 500) return;
    if (err.code === 'VALIDATION_ERROR' && err.errors.length) {
      const { unmatched } = setServerErrors(form, err, { keys });
      if (!unmatched.length) return;
    }
    this.toast.error(errorKey(err.code));
  }
}
