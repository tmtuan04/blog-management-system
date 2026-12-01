import { AbstractControl } from '@angular/forms';
import { ApiError, FieldError } from '../../core/api';

/** Lỗi `server` trên control: `key` (câu `validation.*` của frontend) hoặc `message` (câu backend, Q5) */
export interface ServerFieldError {
  key?: string;
  message?: string;
}

export interface ServerErrorOptions {
  /**
   * Field chỉ backend biết lỗi → key dịch (Q5, docs/phase-4-frontend.md mục 3.3).
   * Không có key thì hiện `message` của backend.
   * @example { email: 'validation.email_taken' }
   */
  keys?: Record<string, string>;
  /**
   * Đổi `field` của backend sang đường dẫn control khi form đặt tên khác DTO.
   * Mặc định dùng nguyên `field`: `translations.en.title` → `form.get('translations.en.title')`.
   */
  path?: (field: string) => string;
}

export interface ServerErrorResult {
  /** Đường dẫn control đã gắn lỗi */
  matched: string[];
  /** Lỗi không tìm thấy control: component hiện thông báo chung (`.alert-inline`) */
  unmatched: FieldError[];
}

/**
 * Gắn lỗi 400 `VALIDATION_ERROR` của backend dưới đúng ô nhập (docs/phase-4-frontend.md mục 3.3).
 * Lỗi đặt ở `control.errors.server`, `field-error` hiện câu; người dùng sửa ô đó thì lỗi tự mất.
 * Field lồng nhau (`translation.title`, `names.vi`, `translations.en.title`) đi theo `form.get(path)`;
 * tab nào có control `invalid` thì component đánh dấu tab đó.
 *
 * @example
 * error: (err: ApiError) => {
 *   const { unmatched } = setServerErrors(this.form, err, { keys: { email: 'validation.email_taken' } });
 *   if (unmatched.length || !err.errors.length) this.formError.set(errorKey(err.code));
 * }
 */
export function setServerErrors(
  form: AbstractControl,
  err: ApiError,
  options: ServerErrorOptions = {},
): ServerErrorResult {
  const matched: string[] = [];
  const unmatched: FieldError[] = [];

  for (const fieldError of err.errors ?? []) {
    const path = options.path?.(fieldError.field) ?? fieldError.field;
    const control = path ? form.get(path) : null;
    if (!control) {
      unmatched.push(fieldError);
      continue;
    }
    const key = options.keys?.[fieldError.field];
    const server: ServerFieldError = key
      ? { key }
      : { message: fieldError.message };
    // Sửa ô thì Angular chạy lại validator và ghi đè `errors`, lỗi server tự mất
    control.setErrors({ ...control.errors, server });
    control.markAsTouched();
    matched.push(path);
  }

  return { matched, unmatched };
}

/**
 * Bấm gửi khi form sai: hiện lỗi mọi ô và đặt focus vào ô lỗi đầu tiên (docs/phase-4-frontend.md mục 3.9).
 * @param formElement thẻ `<form>` (template ref `#formEl`), chỉ tìm ô lỗi bên trong nó
 * @returns `true` nếu form hợp lệ, gửi tiếp được
 *
 * @example
 * submit(formEl: HTMLFormElement) { if (!revealErrors(this.form, formEl)) return; ... }
 */
export function revealErrors(
  form: AbstractControl,
  formElement: HTMLElement,
): boolean {
  if (form.valid) return true;
  form.markAllAsTouched();
  // Phải đọc DOM ở đây: control của Reactive Forms không biết phần tử nào đang hiển thị nó
  const first = formElement.querySelector<HTMLElement>(
    '.ng-invalid[formControlName], .ng-invalid[formControl]',
  );
  first?.focus();
  return false;
}
