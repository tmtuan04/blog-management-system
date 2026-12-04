import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { UpperCasePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { PageMeta } from '../../../core/api';
import { LanguageService } from '../../../core/i18n/language.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { UploadUrlPipe } from '../../../shared/pipes/upload-url.pipe';
import { AdminPostListItem, PostStatus } from './admin-posts.models';
import { queryFromParams } from './admin-posts.query';
import { AdminPostsService } from './admin-posts.service';

/** Màu badge theo trạng thái bản dịch, giống `html/admin/posts.html` */
const STATUS_BADGE: Record<PostStatus, string> = {
  published: 'status-badge--success',
  draft: 'status-badge--warning',
  archived: 'status-badge--muted',
};

/**
 * Màn mẫu danh sách admin `/admin/posts` (UC13, A2), markup theo `html/admin/posts.html`.
 * Màn danh sách admin khác (B2, B3, B4) copy theo màn này.
 *
 * Luồng dữ liệu: query string là nguồn duy nhất của bộ lọc và trang. Mỗi lần query string đổi
 * (bấm trang, Back, tải lại trang) thì đọc lại bằng `queryFromParams` rồi gọi API; `switchMap` hủy
 * request cũ nếu người dùng bấm nhanh. Không giữ bộ lọc trong biến riêng.
 */
@Component({
  selector: 'app-admin-posts-page',
  imports: [
    RouterLink,
    TranslatePipe,
    UpperCasePipe,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    EmptyStateComponent,
    PaginationComponent,
    LocalDatePipe,
    UploadUrlPipe,
  ],
  templateUrl: './admin-posts-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPostsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly postsService = inject(AdminPostsService);
  private readonly language = inject(LanguageService);

  readonly loading = signal(true);
  readonly items = signal<AdminPostListItem[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  /** Lần tải gần nhất lỗi (mạng, 5xx: errorInterceptor đã hiện toast): không hiện bảng, không hiện "chưa có bài" */
  readonly failed = signal(false);

  /** Số dòng skeleton, giống phase 2 */
  readonly skeletonRows = [1, 2, 3, 4, 5];

  constructor() {
    this.route.queryParamMap
      .pipe(
        map(queryFromParams),
        tap(() => this.loading.set(true)),
        switchMap((query) =>
          this.postsService.list(query).pipe(
            // Bắt lỗi trong switchMap để luồng không dừng: đổi trang sau đó vẫn tải được
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        // Trang vượt quá trang cuối (URL sửa tay, hoặc vừa xóa bài cuối của trang cuối): về trang cuối,
        // thay URL hiện tại để nút Back không quay lại trang rỗng. Giữ loading đến khi tải xong trang đó.
        if (
          page &&
          !page.items.length &&
          page.meta.page > page.meta.totalPages &&
          page.meta.totalPages > 0
        ) {
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {
              page: page.meta.totalPages > 1 ? page.meta.totalPages : null,
            },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
          return;
        }
        this.loading.set(false);
        this.failed.set(page === null);
        if (page) {
          this.items.set(page.items);
          this.meta.set(page.meta);
        }
      });
  }

  /** Tên ngôn ngữ gốc theo danh sách ngôn ngữ đang hoạt động; ngôn ngữ đã tắt thì hiện mã */
  languageName(code: string): string {
    return (
      this.language.languages().find((l) => l.code === code)?.name ??
      code.toUpperCase()
    );
  }

  statusBadge(status: PostStatus): string {
    return STATUS_BADGE[status];
  }
}
