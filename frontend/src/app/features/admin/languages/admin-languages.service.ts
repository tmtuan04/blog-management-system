import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiResponse, unwrap } from '../../../core/api';
import {
  AdminLanguage,
  CreateLanguage,
  UpdateLanguage,
} from './admin-languages.models';

/**
 * API quản lý ngôn ngữ (UC16, docs/phase-3-backend.md mục 4.6). Chỉ gọi API và lấy `data`,
 * trạng thái giao diện nằm trong LanguagesPageComponent. `/api/v1`, `Authorization` do interceptor thêm.
 */
@Injectable({ providedIn: 'root' })
export class AdminLanguagesService {
  private readonly http = inject(HttpClient);

  /** Mọi ngôn ngữ kể cả đã tắt, mặc định đứng đầu, không phân trang */
  list(): Observable<AdminLanguage[]> {
    return this.http
      .get<ApiResponse<AdminLanguage[]>>('/admin/languages')
      .pipe(unwrap());
  }

  create(body: CreateLanguage): Observable<AdminLanguage> {
    return this.http
      .post<ApiResponse<AdminLanguage>>('/admin/languages', body)
      .pipe(unwrap());
  }

  update(id: number, body: UpdateLanguage): Observable<AdminLanguage> {
    return this.http
      .patch<ApiResponse<AdminLanguage>>(`/admin/languages/${id}`, body)
      .pipe(unwrap());
  }

  setDefault(id: number): Observable<AdminLanguage> {
    return this.http
      .patch<ApiResponse<AdminLanguage>>(`/admin/languages/${id}/default`, {})
      .pipe(unwrap());
  }

  remove(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`/admin/languages/${id}`)
      .pipe(map(() => undefined));
  }
}
