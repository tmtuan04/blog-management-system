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
  AdminCategory,
  AdminCategoryQuery,
  SaveCategory,
} from './admin-categories.models';

/**
 * API quản lý danh mục (UC15, docs/phase-3-backend.md mục 4.6). Chỉ gọi API và lấy `data`,
 * trạng thái giao diện nằm trong CategoriesPageComponent. `/api/v1`, `Authorization` do interceptor thêm.
 */
@Injectable({ providedIn: 'root' })
export class AdminCategoriesService {
  private readonly http = inject(HttpClient);

  list(query: AdminCategoryQuery): Observable<Paginated<AdminCategory>> {
    return this.http
      .get<ApiResponse<AdminCategory[]>>('/admin/categories', {
        params: toParams(query),
      })
      .pipe(unwrapPage());
  }

  create(body: SaveCategory): Observable<AdminCategory> {
    return this.http
      .post<ApiResponse<AdminCategory>>('/admin/categories', body)
      .pipe(unwrap());
  }

  update(id: number, body: SaveCategory): Observable<AdminCategory> {
    return this.http
      .patch<ApiResponse<AdminCategory>>(`/admin/categories/${id}`, body)
      .pipe(unwrap());
  }

  remove(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`/admin/categories/${id}`)
      .pipe(map(() => undefined));
  }
}
