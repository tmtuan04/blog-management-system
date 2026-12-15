import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, unwrap } from '../../core/api';
import { PublicPage } from './pages.models';

/** API trang tĩnh (UC11). Danh sách link header, footer: `StaticPagesService` (core/public) */
@Injectable({ providedIn: 'root' })
export class PagesService {
  private readonly http = inject(HttpClient);

  /** Trang đang ẩn hoặc key không có: 404 `NOT_FOUND` */
  get(key: string): Observable<PublicPage> {
    return this.http
      .get<ApiResponse<PublicPage>>(`/pages/${encodeURIComponent(key)}`)
      .pipe(unwrap());
  }
}
