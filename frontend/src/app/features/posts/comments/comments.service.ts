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
import { CommentThread, NewComment, PostComment } from './comments.models';

/** Số bình luận gốc mỗi lần tải: tối đa backend cho (50), bài trong đồ án ít khi vượt */
export const COMMENT_PAGE_SIZE = 50;

/**
 * API bình luận (UC08, docs/phase-3-backend.md mục 4).
 * `GET` là route optionalAuth: authInterceptor gửi token nếu có, để backend tính `canDelete`.
 */
@Injectable({ providedIn: 'root' })
export class CommentsService {
  private readonly http = inject(HttpClient);

  /** Bình luận gốc mới nhất trước, mỗi bình luận kèm các trả lời */
  list(translationId: number, page = 1): Observable<Paginated<CommentThread>> {
    return this.http
      .get<ApiResponse<CommentThread[]>>(
        `/post-translations/${translationId}/comments`,
        { params: toParams({ page, limit: COMMENT_PAGE_SIZE }) },
      )
      .pipe(unwrapPage());
  }

  /** Gửi bình luận gốc hoặc trả lời; backend trả bình luận vừa tạo */
  create(translationId: number, body: NewComment): Observable<PostComment> {
    return this.http
      .post<ApiResponse<PostComment>>(
        `/post-translations/${translationId}/comments`,
        body,
      )
      .pipe(unwrap());
  }

  /** Xóa bình luận (bình luận gốc thì xóa luôn các trả lời) */
  remove(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`/comments/${id}`)
      .pipe(map(() => undefined));
  }
}
