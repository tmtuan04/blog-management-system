import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, unwrap } from '../../core/api';
import { PostCard } from '../../core/models/post-card.model';
import { PostDetail } from './post-detail.models';

/**
 * API chi tiết bài viết (UC06, docs/phase-3-backend.md mục 4).
 * Chỉ gọi API và lấy `data`, không giữ trạng thái giao diện.
 * Slug là slug của bản dịch ở ngôn ngữ đang chọn: `Accept-Language` do interceptor thêm, nên gọi
 * slug của ngôn ngữ khác sẽ nhận 404.
 */
@Injectable({ providedIn: 'root' })
export class PostsService {
  private readonly http = inject(HttpClient);

  /**
   * Chi tiết bài. Mỗi lần gọi có thể tăng lượt xem (mỗi IP 1 lần / giờ / bản dịch),
   * nên chỉ gọi một lần cho mỗi lần mở bài. Không có hoặc chưa đăng thì 404 `NOT_FOUND`.
   */
  getBySlug(slug: string): Observable<PostDetail> {
    return this.http
      .get<ApiResponse<PostDetail>>(`/posts/${encodeURIComponent(slug)}`)
      .pipe(unwrap());
  }

  /** Tối đa 4 bài cùng danh mục, cùng ngôn ngữ, bỏ bài đang xem. Slug không có thì 404 như trên. */
  getRelated(slug: string): Observable<PostCard[]> {
    return this.http
      .get<ApiResponse<PostCard[]>>(
        `/posts/${encodeURIComponent(slug)}/related`,
      )
      .pipe(unwrap());
  }
}
