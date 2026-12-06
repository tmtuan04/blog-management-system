import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Validator dùng chung, ràng buộc giống DTO backend (docs/phase-4-frontend.md mục 3.9).
 * Tên lỗi khớp câu mặc định của `field-error` (FIELD_ERROR_KEYS); lỗi khác truyền `messages` cho field-error.
 *
 * @example
 * fb.nonNullable.group({
 *   email: ['', [AppValidators.required, AppValidators.email]],
 *   password: ['', [AppValidators.required, AppValidators.password]],
 *   confirmPassword: ['', [AppValidators.required, AppValidators.matchField('password')]],
 *   fullName: ['', [AppValidators.required, AppValidators.length(2, 150)]],
 * })
 */

/** Giống `NewPasswordField` của backend: ít nhất 8 ký tự, có chữ và số, tối đa 72 (bcrypt) */
const PASSWORD = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
/** Đủ chặt để bắt lỗi gõ thường gặp; backend (`IsEmail`) vẫn là nơi kiểm tra cuối */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMAIL_MAX = 255;

const text = (control: AbstractControl): string =>
  typeof control.value === 'string' ? control.value : '';

export const AppValidators = {
  /** Bắt buộc, chuỗi chỉ có khoảng trắng cũng tính là rỗng (backend trim trước khi kiểm tra). Lỗi `required` */
  required(control: AbstractControl): ValidationErrors | null {
    const value = control.value as unknown;
    if (value === null || value === undefined) return { required: true };
    if (typeof value === 'string' && value.trim() === '')
      return { required: true };
    if (Array.isArray(value) && value.length === 0) return { required: true };
    return null;
  },

  /** Email hợp lệ, tối đa 255 ký tự. Rỗng thì bỏ qua (để `required` báo). Lỗi `email` */
  email(control: AbstractControl): ValidationErrors | null {
    const value = text(control).trim();
    if (!value) return null;
    return EMAIL.test(value) && value.length <= EMAIL_MAX
      ? null
      : { email: true };
  },

  /** Mật khẩu mới: 8-72 ký tự, có cả chữ và số. Lỗi `password` */
  password(control: AbstractControl): ValidationErrors | null {
    const value = text(control);
    if (!value) return null;
    return PASSWORD.test(value) ? null : { password: true };
  },

  /**
   * Độ dài sau khi trim trong [min, max]. Lỗi `length: { min, max }`; field-error cần `messages.length`.
   * Rỗng thì bỏ qua (để `required` báo).
   */
  length(min: number, max: number): ValidatorFn {
    return (control) => {
      const value = text(control).trim();
      if (!value) return null;
      return value.length >= min && value.length <= max
        ? null
        : { length: { min, max } };
    };
  },

  /**
   * Bằng giá trị của control anh em `field` (xác nhận mật khẩu). Lỗi `mismatch`.
   * Control `field` đổi thì gọi `confirm.updateValueAndValidity()` để kiểm tra lại.
   */
  matchField(field: string): ValidatorFn {
    return (control) => {
      const other = control.parent?.get(field);
      if (!other || !control.value) return null;
      return other.value === control.value ? null : { mismatch: true };
    };
  },
};
