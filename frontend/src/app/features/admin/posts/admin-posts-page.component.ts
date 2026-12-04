import { UpperCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { PageMeta } from '../../../core/api';
import { LanguageService } from '../../../core/i18n/language.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { UploadUrlPipe } from '../../../shared/pipes/upload-url.pipe';
import {
  AdminPostFilters,
  AdminPostListItem,
  CategoryOption,
  PostStatus,
  PostStatusCounts,
} from './admin-posts.models';
import { queryFromParams } from './admin-posts.query';
import { AdminPostsService } from './admin-posts.service';

/** Màu badge theo trạng thái bản dịch, giống `html/admin/posts.html` */
const STATUS_BADGE: Record<PostStatus, string> = {
  published: 'status-badge--success',
  draft: 'status-badge--warning',
  archived: 'status-badge--muted',
};

/** Key dịch của từng trạng thái, viết đủ ra đây để `npm run i18n:check` thấy (không ghép chuỗi trong template) */
const STATUS_LABEL: Record<PostStatus, string> = {
  draft: 'post.status.draft',
  published: 'post.status.published',
  archived: 'post.status.archived',
};

/** Tab trạng thái (`post-status-tabs`): `status: null` là "Tất cả"; `count` là key trong `PostStatusCounts` */
const STATUS_TABS: {
  status: PostStatus | null;
  label: string;
  count: keyof PostStatusCounts;
}[] = [
  { status: null, label: 'admin.posts.tab_all', count: 'all' },
  { status: 'draft', label: STATUS_LABEL.draft, count: 'draft' },
  { status: 'published', label: STATUS_LABEL.published, count: 'published' },
  { status: 'archived', label: STATUS_LABEL.archived, count: 'archived' },
];

/** Chờ người dùng ngừng gõ rồi mới đổi URL và gọi API (docs/phase-4-frontend.md mục 4.3) */
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * Màn mẫu danh sách admin `/admin/posts` (UC13, A2), markup theo `html/admin/posts.html`.
 * Màn danh sách admin khác (B2, B3, B4) copy theo màn này.
 *
 * Luồng dữ liệu: query string là nguồn duy nhất của tab, bộ lọc và trang. Thao tác của người dùng
 * (bấm tab, chọn ô lọc, gõ tìm, bấm trang) chỉ đổi URL; mỗi lần URL đổi (kể cả Back, tải lại trang)
 * thì đọc lại bằng `queryFromParams` rồi gọi API. `switchMap` hủy request cũ nếu người dùng thao tác
 * nhanh. Không giữ bộ lọc trong biến riêng nên URL và màn không bao giờ lệch nhau.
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

  readonly tabs = STATUS_TABS;
  /** Số dòng skeleton, giống phase 2 */
  readonly skeletonRows = [1, 2, 3, 4, 5];

  /** Tab, bộ lọc, trang đang áp dụng, đọc từ URL */
  readonly query = toSignal(
    this.route.queryParamMap.pipe(map(queryFromParams)),
    { requireSync: true },
  );
  /** Có tab hoặc bộ lọc đang áp dụng: danh sách rỗng là "không khớp", không phải "chưa có bài" */
  readonly filtered = computed(() => {
    const { status, language, categoryId, q } = this.query();
    return !!(status || language || categoryId || q);
  });

  readonly loading = signal(true);
  readonly items = signal<AdminPostListItem[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  /** Lần tải gần nhất lỗi (mạng, 5xx: errorInterceptor đã hiện toast): không hiện bảng, không hiện "chưa có bài" */
  readonly failed = signal(false);
  /** Số đếm trên tab; `null` khi đang tải hoặc lỗi thì ẩn số, giống phase 2 */
  readonly counts = signal<PostStatusCounts | null>(null);

  readonly languages = this.language.languages;
  /** Ô lọc danh mục, tên theo ngôn ngữ đang chọn: đổi ngôn ngữ thì tải lại */
  readonly categories = toSignal(
    toObservable(this.language.current).pipe(
      switchMap(() =>
        this.postsService
          .categories()
          .pipe(catchError(() => of<CategoryOption[]>([]))),
      ),
    ),
    { initialValue: [] as CategoryOption[] },
  );

  /**
   * Chữ trong ô tìm. Theo `q` trên URL khi URL đổi từ nơi khác (Back, "Xóa bộ lọc"), nhưng giữ nguyên chữ
   * người dùng đang gõ nếu chữ đó đã khớp `q` (ví dụ còn dấu cách ở cuối), để ô không bị sửa giữa chừng.
   */
  readonly searchText = linkedSignal<string, string>({
    source: () => this.query().q ?? '',
    computation: (q, previous) =>
      previous && normalizeSearch(previous.value) === q ? previous.value : q,
  });
  /** Chữ người dùng gõ, debounce rồi mới ghi lên URL */
  private readonly searchInput$ = new Subject<string>();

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
        if (page && isPastLastPage(page.items.length, page.meta)) {
          const last = page.meta.totalPages;
          this.navigate({ page: last > 1 ? last : null }, true);
          return;
        }
        this.loading.set(false);
        this.failed.set(page === null);
        if (page) {
          this.items.set(page.items);
          this.meta.set(page.meta);
        }
      });

    // Số đếm chỉ phụ thuộc bộ lọc, không phụ thuộc tab và trang: bấm tab, bấm trang không gọi lại
    this.route.queryParamMap
      .pipe(
        map((params): AdminPostFilters => {
          const { language, categoryId, q } = queryFromParams(params);
          return { language, categoryId, q };
        }),
        distinctUntilChanged(
          (a, b) =>
            a.language === b.language &&
            a.categoryId === b.categoryId &&
            a.q === b.q,
        ),
        tap(() => this.counts.set(null)),
        switchMap((filters) =>
          this.postsService.counts(filters).pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((counts) => this.counts.set(counts));

    this.searchInput$
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed())
      .subscribe((value) => this.applySearch(value));
  }

  /** Link của tab: đổi `status`, giữ bộ lọc khác (`queryParamsHandling: 'merge'`), về trang 1 */
  tabParams(status: PostStatus | null): Params {
    return { status, page: null };
  }

  onSearchInput(value: string): void {
    this.searchText.set(value);
    this.searchInput$.next(value);
  }

  /** Enter trong ô tìm: áp dụng ngay, không chờ debounce */
  onSearchSubmit(event: Event): void {
    event.preventDefault();
    this.applySearch(this.searchText());
  }

  onLanguageChange(code: string): void {
    this.applyFilters({ language: code || null });
  }

  onCategoryChange(id: string): void {
    this.applyFilters({ categoryId: id || null });
  }

  /** Nút "Xóa bộ lọc" khi không có bài khớp: bỏ hết tab, bộ lọc, trang */
  clearFilters(): void {
    void this.router.navigate([], { relativeTo: this.route });
  }

  /** Tên ngôn ngữ gốc theo danh sách ngôn ngữ đang hoạt động; ngôn ngữ đã tắt thì hiện mã */
  languageName(code: string): string {
    return (
      this.languages().find((l) => l.code === code)?.name ?? code.toUpperCase()
    );
  }

  /**
   * Slug cho "Xem trên blog": bản dịch ở ngôn ngữ đang chọn, chỉ khi đã đăng. `GET /posts/:slug` tìm slug
   * theo `Accept-Language`, nên slug của ngôn ngữ khác sẽ ra 404. `null` thì ẩn mục này.
   */
  blogSlug(post: AdminPostListItem): string | null {
    const translation = post.translations.find(
      (t) => t.code === this.language.current(),
    );
    return translation?.status === 'published' ? translation.slug : null;
  }

  statusBadge(status: PostStatus): string {
    return STATUS_BADGE[status];
  }

  statusLabel(status: PostStatus): string {
    return STATUS_LABEL[status];
  }

  /** Trim, tối đa 100 ký tự như backend; không đổi so với URL thì thôi (gõ rồi xóa về như cũ) */
  private applySearch(value: string): void {
    const q = normalizeSearch(value);
    if (q !== (this.query().q ?? '')) this.applyFilters({ q: q || null });
  }

  /** Đổi bộ lọc: ghi lên URL, giữ tham số khác, về trang 1 (trang cũ có thể không còn). `null` là bỏ tham số */
  private applyFilters(changes: Params): void {
    this.navigate({ ...changes, page: null });
  }

  private navigate(queryParams: Params, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}

/** API trả trang rỗng vì `page` lớn hơn trang cuối (và vẫn còn bài ở trang trước) */
function isPastLastPage(count: number, meta: PageMeta): boolean {
  return count === 0 && meta.totalPages > 0 && meta.page > meta.totalPages;
}

/** Từ khóa gửi lên API: bỏ khoảng trắng hai đầu, tối đa 100 ký tự như backend */
function normalizeSearch(value: string): string {
  return value.trim().slice(0, 100);
}
