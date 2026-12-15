import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, Paginated, toParams, unwrapPage } from '../../core/api';
import { PostCard } from '../../core/models/post-card.model';

/**
 * API của trang chủ (UC05, docs/phase-3-backend.md mục 4). Chip danh mục, "Đọc nhiều nhất": `PublicService`.
 * Ngôn ngữ do languageInterceptor gửi qua Accept-Language, nên kết quả theo ngôn ngữ đang chọn.
 */
@Injectable({ providedIn: 'root' })
export class HomeService {
  private readonly http = inject(HttpClient);

  /** Bài mới nhất, 10 bài mỗi trang (mặc định của backend) */
  latest(page: number): Observable<Paginated<PostCard>> {
    return this.http
      .get<ApiResponse<PostCard[]>>('/posts', { params: toParams({ page }) })
      .pipe(unwrapPage());
  }
}
