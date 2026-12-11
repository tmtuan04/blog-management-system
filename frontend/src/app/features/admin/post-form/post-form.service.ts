import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiResponse, unwrap } from '../../../core/api';
import {
  AdminPostDetail,
  CreatePostBody,
  CreateTranslationBody,
  UpdatePostBody,
  UpdateTranslationBody,
} from './post-form.models';

/**
 * API tạo, sửa bài và bản dịch (UC13, docs/phase-3-backend.md mục 4.5) cho màn soạn bài (A5).
 * Chỉ gọi API và lấy `data`, không giữ trạng thái giao diện. Danh mục cho ô chọn dùng
 * `AdminPostsService.categories()` của màn danh sách.
 *
 * Mọi route tạo/sửa trả về cả bài (`AdminPostDetail`): màn dùng response để cập nhật slug,
 * trạng thái, ngày đăng mà không cần tải lại.
 */
@Injectable({ providedIn: 'root' })
export class PostFormService {
  private readonly http = inject(HttpClient);

  /** Bài kèm mọi bản dịch. Bài của người khác: 403, không tồn tại: 404 */
  get(id: number): Observable<AdminPostDetail> {
    return this.http
      .get<ApiResponse<AdminPostDetail>>(`/admin/posts/${id}`)
      .pipe(unwrap());
  }

  /** Tạo bài và bản gốc trong một transaction. Bản dịch thêm sau bằng `addTranslation()` */
  create(body: CreatePostBody): Observable<AdminPostDetail> {
    return this.http
      .post<ApiResponse<AdminPostDetail>>('/admin/posts', body)
      .pipe(unwrap());
  }

  /** Sửa phần dùng chung (danh mục, thumbnail) */
  update(id: number, body: UpdatePostBody): Observable<AdminPostDetail> {
    return this.http
      .patch<ApiResponse<AdminPostDetail>>(`/admin/posts/${id}`, body)
      .pipe(unwrap());
  }

  addTranslation(
    id: number,
    body: CreateTranslationBody,
  ): Observable<AdminPostDetail> {
    return this.http
      .post<ApiResponse<AdminPostDetail>>(
        `/admin/posts/${id}/translations`,
        body,
      )
      .pipe(unwrap());
  }

  /** Sửa một bản dịch (cả bản gốc). Đổi tiêu đề thì backend sinh lại slug */
  updateTranslation(
    id: number,
    code: string,
    body: UpdateTranslationBody,
  ): Observable<AdminPostDetail> {
    return this.http
      .patch<ApiResponse<AdminPostDetail>>(
        `/admin/posts/${id}/translations/${encodeURIComponent(code)}`,
        body,
      )
      .pipe(unwrap());
  }

  /** Xóa bản dịch và bình luận của nó. Bản gốc: 400 */
  removeTranslation(id: number, code: string): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(
        `/admin/posts/${id}/translations/${encodeURIComponent(code)}`,
      )
      .pipe(map(() => undefined));
  }
}
