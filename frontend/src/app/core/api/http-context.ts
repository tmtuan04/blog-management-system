import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * Tắt toast lỗi mạng / lỗi 5xx của errorInterceptor cho một request,
 * khi component tự hiện lỗi đó (ví dụ dòng lỗi dưới editor khi upload ảnh).
 *
 * @example this.http.post(url, body, { context: skipErrorToast() })
 */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

export function skipErrorToast(context = new HttpContext()): HttpContext {
  return context.set(SKIP_ERROR_TOAST, true);
}

/**
 * Request tới file tĩnh của backend (ảnh đã tải lên `/uploads/...`), không phải API: apiUrlInterceptor
 * không thêm `/api/v1`. Không dùng danh sách prefix như `/i18n/` vì `POST /uploads/images` là route API.
 *
 * @example this.http.get('/uploads/images/a.webp', { responseType: 'blob', context: staticFile() })
 */
export const STATIC_FILE = new HttpContextToken<boolean>(() => false);

export function staticFile(context = new HttpContext()): HttpContext {
  return context.set(STATIC_FILE, true);
}
