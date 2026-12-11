import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApiResponse,
  Paginated,
  toParams,
  unwrap,
  unwrapPage,
} from '../../core/api';
import { PostCard } from '../../core/models/post-card.model';
import { PublicCategory } from './home.models';

/**
 * API của trang chủ (UC05, docs/phase-3-backend.md mục 4).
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

  /** Sidebar "Đọc nhiều nhất": backend cho tối đa 10, mặc định 5 */
  popular(limit = 5): Observable<PostCard[]> {
    return this.http
      .get<ApiResponse<PostCard[]>>('/posts/popular', {
        params: toParams({ limit }),
      })
      .pipe(unwrap());
  }

  /** Chip danh mục và khối "Danh mục" ở sidebar */
  categories(): Observable<PublicCategory[]> {
    return this.http
      .get<ApiResponse<PublicCategory[]>>('/categories')
      .pipe(unwrap());
  }
}
