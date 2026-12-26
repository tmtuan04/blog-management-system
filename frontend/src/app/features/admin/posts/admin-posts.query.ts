import { ParamMap } from '@angular/router';
import {
  AdminPostQuery,
  POST_STATUSES,
  PostStatus,
} from './admin-posts.models';

/** Số nguyên dương từ query string, giá trị khác (rỗng, chữ, 0, âm, số lẻ) thì `undefined` */
function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n >= 1 ? n : undefined;
}

/**
 * Query string của `/admin/posts` → query của `GET /admin/posts`. URL do người dùng sửa tay được, nên
 * giá trị sai bị bỏ (về mặc định) thay vì gửi lên để backend trả 400:
 * `?status=abc` thành tab "Tất cả", `?page=0` thành trang 1, `?q=` dài quá 100 ký tự bị cắt.
 *
 * @example queryFromParams(convertToParamMap({ status: 'draft', page: '2' })) → { status: 'draft', page: 2 }
 */
export function queryFromParams(params: ParamMap): AdminPostQuery {
  const status = params.get('status');
  const language = params.get('language')?.trim();
  const q = params.get('q')?.trim().slice(0, 100);
  return {
    status: POST_STATUSES.includes(status as PostStatus)
      ? (status as PostStatus)
      : undefined,
    language: language || undefined,
    categoryId: positiveInt(params.get('categoryId')),
    authorId: positiveInt(params.get('authorId')),
    q: q || undefined,
    page: positiveInt(params.get('page')),
  };
}
