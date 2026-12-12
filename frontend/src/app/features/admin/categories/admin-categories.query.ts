import { ParamMap } from '@angular/router';
import { AdminCategoryQuery } from './admin-categories.models';

/** Số nguyên dương từ query string, giá trị khác (rỗng, chữ, 0, âm, số lẻ) thì `undefined` */
function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n >= 1 ? n : undefined;
}

/**
 * Query string của `/admin/categories` → query của `GET /admin/categories`. URL do người dùng sửa tay được,
 * nên giá trị sai bị bỏ thay vì gửi lên để backend trả 400: `?page=0` thành trang 1,
 * `?q=` dài quá 100 ký tự bị cắt.
 *
 * @example queryFromParams(convertToParamMap({ q: 'du', page: '2' })) → { q: 'du', page: 2 }
 */
export function queryFromParams(params: ParamMap): AdminCategoryQuery {
  const q = params.get('q')?.trim().slice(0, 100);
  return { q: q || undefined, page: positiveInt(params.get('page')) };
}
