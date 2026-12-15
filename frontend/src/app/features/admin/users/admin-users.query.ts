import { ParamMap } from '@angular/router';
import { AdminUserQuery, USER_ROLES } from './admin-users.models';

/** Số nguyên dương từ query string, giá trị khác (rỗng, chữ, 0, âm, số lẻ, quá lớn) thì `undefined` */
function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n >= 1 && Number.isSafeInteger(n) ? n : undefined;
}

/**
 * Query string của `/admin/users` → query của `GET /admin/users`. URL do người dùng sửa tay được,
 * nên giá trị sai bị bỏ thay vì gửi lên để backend trả 400: `?role=abc` thành "Tất cả vai trò",
 * `?isActive=1` thành "Tất cả trạng thái", `?page=0` thành trang 1, `?q=` dài quá 100 ký tự bị cắt.
 *
 * @example queryFromParams(convertToParamMap({ role: 'blog_owner', isActive: 'false' }))
 * // → { role: 'blog_owner', isActive: false }
 */
export function queryFromParams(params: ParamMap): AdminUserQuery {
  const role = params.get('role');
  const isActive = params.get('isActive');
  const q = params.get('q')?.trim().slice(0, 100);
  return {
    q: q || undefined,
    role: USER_ROLES.includes(role as never)
      ? (role as AdminUserQuery['role'])
      : undefined,
    isActive:
      isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    page: positiveInt(params.get('page')),
  };
}
