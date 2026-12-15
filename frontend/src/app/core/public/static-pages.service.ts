import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, map, tap } from 'rxjs';
import { ApiResponse, unwrap } from '../api';

/**
 * Link trang tĩnh trên footer, đúng thứ tự phase 2. Danh sách trang cố định (requirements D12); tên link
 * là chữ tĩnh trong file dịch, không lấy tiêu đề từ CSDL (requirements UC18).
 */
const FOOTER_LINKS = [
  { key: 'about', label: 'footer.about' },
  { key: 'contact', label: 'footer.contact' },
  { key: 'privacy', label: 'footer.privacy' },
] as const;

/**
 * Trang tĩnh đang hiển thị (UC11), dùng chung cho header, menu mobile và footer của public-layout, auth-layout.
 * Trang bị ẩn thì không có link. Chưa tải được thì không hiện link nào; tải lại bị lỗi thì giữ kết quả cũ.
 */
@Injectable({ providedIn: 'root' })
export class StaticPagesService {
  private readonly http = inject(HttpClient);
  private readonly visibleKeys = signal<readonly string[]>([]);

  readonly footerLinks = computed(() =>
    FOOTER_LINKS.filter((link) => this.visibleKeys().includes(link.key)),
  );
  /** Menu header chỉ có trang Giới thiệu */
  readonly showAbout = computed(() => this.visibleKeys().includes('about'));

  /** `GET /pages`. Layout gọi lúc mở và khi đổi ngôn ngữ (docs/phase-4-frontend.md mục 3.4) */
  refresh(): Observable<void> {
    return this.http.get<ApiResponse<{ key: string }[]>>('/pages').pipe(
      unwrap(),
      tap((pages) => this.visibleKeys.set(pages.map((page) => page.key))),
      map(() => undefined),
      // Lỗi mạng, 5xx: errorInterceptor đã hiện toast
      catchError(() => EMPTY),
    );
  }
}
