import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, toParams, unwrap } from '../api';
import { PublicCategory } from '../models/category.model';
import { PostCard } from '../models/post-card.model';

/**
 * API dùng chung của các trang đọc (trang chủ, danh mục, tìm kiếm): chip danh mục và sidebar.
 * Ngôn ngữ do languageInterceptor gửi qua Accept-Language, nên kết quả theo ngôn ngữ đang chọn.
 */
@Injectable({ providedIn: 'root' })
export class PublicService {
  private readonly http = inject(HttpClient);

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
