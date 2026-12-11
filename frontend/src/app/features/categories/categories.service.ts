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
import { CategoryDetail } from './categories.models';

/**
 * API trang bài theo danh mục (UC07, docs/phase-3-backend.md mục 4).
 * Slug là slug ở ngôn ngữ đang chọn (Accept-Language do interceptor thêm): slug sai hoặc của ngôn ngữ
 * khác thì 404 `NOT_FOUND`.
 */
@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly http = inject(HttpClient);

  /** Tên, số bài, slug ở các ngôn ngữ */
  detail(slug: string): Observable<CategoryDetail> {
    return this.http
      .get<ApiResponse<CategoryDetail>>(
        `/categories/${encodeURIComponent(slug)}`,
      )
      .pipe(unwrap());
  }

  /** Bài đã đăng của danh mục, 10 bài mỗi trang (mặc định của backend) */
  posts(slug: string, page: number): Observable<Paginated<PostCard>> {
    return this.http
      .get<ApiResponse<PostCard[]>>(
        `/categories/${encodeURIComponent(slug)}/posts`,
        { params: toParams({ page }) },
      )
      .pipe(unwrapPage());
  }
}
