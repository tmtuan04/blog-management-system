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

/**
 * `?page=` trên URL: chỉ nhận chuỗi chữ số thập phân của số nguyên dương an toàn, còn lại coi như trang 1.
 * Không dùng `Number()` trơn vì nó nhận cả `1e3`, `0x10`, ` 5 `.
 * Dùng ở các màn danh sách public (trang chủ, danh mục, tìm kiếm).
 */
export function pageFromParam(value: string | null): number {
  if (value === null || !/^[1-9]\d*$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) ? page : 1;
}
