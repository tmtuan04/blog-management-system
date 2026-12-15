import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, unwrap } from '../../../core/api';
import { AdminPage, AdminPageListItem, SavePage } from './admin-pages.models';

/** API quản lý trang tĩnh (UC18, docs/phase-3-backend.md mục 4.6) */
@Injectable({ providedIn: 'root' })
export class AdminPagesService {
  private readonly http = inject(HttpClient);

  /** Mọi trang kể cả đang ẩn, không phân trang */
  list(): Observable<AdminPageListItem[]> {
    return this.http
      .get<ApiResponse<AdminPageListItem[]>>('/admin/pages')
      .pipe(unwrap());
  }

  get(key: string): Observable<AdminPage> {
    return this.http
      .get<ApiResponse<AdminPage>>(`/admin/pages/${encodeURIComponent(key)}`)
      .pipe(unwrap());
  }

  save(key: string, body: SavePage): Observable<AdminPage> {
    const url = `/admin/pages/${encodeURIComponent(key)}`;
    return this.http.put<ApiResponse<AdminPage>>(url, body).pipe(unwrap());
  }
}
