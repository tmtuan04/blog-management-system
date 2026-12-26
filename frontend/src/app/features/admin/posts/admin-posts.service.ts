import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  ApiResponse,
  Paginated,
  toParams,
  unwrap,
  unwrapPage,
} from '../../../core/api';
import {
  AdminPostFilters,
  AdminPostListItem,
  AdminPostQuery,
  AuthorOption,
  CategoryOption,
  PostStatusCounts,
} from './admin-posts.models';

/**
 * API danh sách bài viết (UC13, docs/phase-3-backend.md mục 4.5).
 * Chỉ gọi API và lấy `data`, không giữ trạng thái giao diện: trạng thái nằm trong AdminPostsPageComponent.
 * `/api/v1`, `Authorization`, `Accept-Language` do interceptor thêm.
 */
@Injectable({ providedIn: 'root' })
export class AdminPostsService {
  private readonly http = inject(HttpClient);

  list(query: AdminPostQuery): Observable<Paginated<AdminPostListItem>> {
    return this.http
      .get<ApiResponse<AdminPostListItem[]>>('/admin/posts', {
        params: toParams(query),
      })
      .pipe(unwrapPage());
  }

  /**
   * Số đếm trên tab trạng thái. Chỉ gửi bộ lọc: backend trả 400 nếu có `status`, `page`,
   * nên không truyền thẳng `AdminPostQuery` vào đây.
   */
  counts(filters: AdminPostFilters): Observable<PostStatusCounts> {
    const { language, categoryId, authorId, q } = filters;
    return this.http
      .get<ApiResponse<PostStatusCounts>>('/admin/posts/counts', {
        params: toParams({ language, categoryId, authorId, q }),
      })
      .pipe(unwrap());
  }

  /**
   * Danh mục cho ô lọc: `GET /categories` (public, tên theo `Accept-Language`, đã có mọi danh mục).
   * Chỉ lấy `id`, `name`; gọi lại khi đổi ngôn ngữ để tên đổi theo.
   */
  categories(): Observable<CategoryOption[]> {
    return this.http.get<ApiResponse<CategoryOption[]>>('/categories').pipe(
      unwrap(),
      map((items) => items.map(({ id, name }) => ({ id, name }))),
    );
  }

  /** Tác giả cho ô lọc, chỉ Super Admin gọi được */
  authors(): Observable<AuthorOption[]> {
    return this.http
      .get<ApiResponse<AuthorOption[]>>('/admin/posts/authors')
      .pipe(unwrap());
  }

  /** Super Admin gỡ bài: mọi bản dịch đang đăng chuyển sang `archived` */
  archive(id: number): Observable<void> {
    return this.http
      .patch<ApiResponse<null>>(`/admin/posts/${id}/archive`, {})
      .pipe(map(() => undefined));
  }

  /** Xóa bài, mọi bản dịch, bình luận và thumbnail */
  remove(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`/admin/posts/${id}`)
      .pipe(map(() => undefined));
  }
}
