import { ApiError } from '../../core/api';
import { errorKey } from '../../core/i18n/error-key';

/**
 * Lỗi khi gửi form tài khoản (đăng ký, quên / đặt lại mật khẩu) không gắn được vào ô nào:
 * key dịch cho `.alert-inline` trên form. `null`: không hiện gì trên form
 * (lỗi mạng, 5xx đã có toast của errorInterceptor).
 *
 * 429 dùng câu chung `error.too_many_requests`: `auth.error.too_many_attempts` ghi "15 phút",
 * chỉ đúng với giới hạn của màn đăng nhập.
 */
export function authFormErrorKey(err: ApiError): string | null {
  if (err.status === 0 || err.status >= 500) return null;
  return errorKey(err.code);
}
