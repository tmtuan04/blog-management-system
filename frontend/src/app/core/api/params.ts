import { HttpParams } from '@angular/common/http';

/** Giá trị được gửi lên query string. Giá trị khác (object, mảng) không dùng cho query của API này */
type QueryValue = string | number | boolean | null | undefined;

/**
 * Đổi object query (bộ lọc, `page`) thành `HttpParams`, bỏ các giá trị rỗng: `undefined`, `null`, `''`.
 * Ô lọc để trống thì không gửi gì, thay vì `?q=&categoryId=` (backend coi tham số lạ là 400).
 * Số và boolean đổi thành chuỗi; `0`, `false` vẫn được gửi.
 *
 * @example
 * this.http.get('/admin/posts', { params: toParams({ page: 2, q: '', status: undefined }) });
 * // → /admin/posts?page=2
 */
export function toParams<T extends { [K in keyof T]: QueryValue }>(
  query: T,
): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query) as [string, QueryValue][]) {
    if (value === undefined || value === null || value === '') continue;
    params = params.set(key, String(value));
  }
  return params;
}
