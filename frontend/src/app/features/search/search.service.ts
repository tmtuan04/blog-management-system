import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, Paginated, toParams, unwrapPage } from '../../core/api';
import { PostCard } from '../../core/models/post-card.model';

/**
 * API tìm kiếm toàn văn (UC19, docs/phase-3-backend.md mục 4).
 * Chỉ tìm trong bài ở ngôn ngữ đang chọn (Accept-Language do interceptor thêm), liên quan nhất trước.
 */
@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly http = inject(HttpClient);

  /** 10 bài mỗi trang (mặc định của backend). `q` ngoài 2-100 ký tự thì backend trả 400 */
  posts(q: string, page: number): Observable<Paginated<PostCard>> {
    return this.http
      .get<ApiResponse<PostCard[]>>('/search', {
        params: toParams({ q, page }),
      })
      .pipe(unwrapPage());
  }
}
