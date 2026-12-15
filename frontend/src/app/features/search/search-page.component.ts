import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Subject,
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { PageMeta, isClientError, pageFromParam } from '../../core/api';
import { errorKey } from '../../core/i18n/error-key';
import { LanguageService } from '../../core/i18n/language.service';
import { PublicCategory } from '../../core/models/category.model';
import { PostCard } from '../../core/models/post-card.model';
import { PublicService } from '../../core/public/public.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import {
  PostCardComponent,
  PostCardSkeletonComponent,
} from '../../shared/components/post-card/post-card.component';
import { PublicAsideComponent } from '../../shared/components/public-aside/public-aside.component';
import { ToastService } from '../../shared/components/toast/toast.service';
import { SearchService } from './search.service';

/** Giống `SearchQueryDto` của backend, tính sau khi bỏ khoảng trắng hai đầu */
const SEARCH_MIN_LENGTH = 2;
const SEARCH_MAX_LENGTH = 100;

/**
 * - `idle`: `/search` không có `?q=`, chỉ hiện ô nhập.
 * - `invalid`: từ khóa ngoài 2-100 ký tự, không gọi API.
 * - `failed`: đã có toast (mạng, 5xx: errorInterceptor; 4xx: component).
 */
export type SearchStatus = 'idle' | 'invalid' | 'loading' | 'ready' | 'failed';

/**
 * Kết quả tìm kiếm `/search?q=` (UC19, A7), markup theo `html/public/search.html`.
 * Từ khóa và trang đọc từ URL: ô tìm trên header, ô tìm của màn, nút Back đều đi qua `?q=`.
 * Danh sách, phân trang, sidebar làm như trang chủ (C2): đổi ngôn ngữ thì tìm lại ở ngôn ngữ mới.
 */
@Component({
  selector: 'app-search-page',
  imports: [
    RouterLink,
    TranslatePipe,
    PostCardComponent,
    PostCardSkeletonComponent,
    PaginationComponent,
    EmptyStateComponent,
    PublicAsideComponent,
  ],
  templateUrl: './search-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly searchService = inject(SearchService);
  private readonly publicApi = inject(PublicService);
  private readonly language = inject(LanguageService);
  private readonly toast = inject(ToastService);

  private readonly language$ = toObservable(this.language.current);
  /** Tìm lại từ khóa đang có trên URL: router bỏ qua lần chuyển tới đúng URL đang mở */
  private readonly retry$ = new Subject<void>();

  readonly status = signal<SearchStatus>('idle');
  /** Từ khóa trên URL, đã chuẩn hóa */
  readonly keyword = signal('');
  readonly posts = signal<PostCard[]>([]);
  readonly meta = signal<PageMeta | null>(null);

  /** Tên ngôn ngữ đang chọn, cho câu "Không có bài viết Tiếng Việt nào khớp..." */
  readonly languageName = computed(
    () =>
      this.language
        .languages()
        .find((lang) => lang.code === this.language.current())?.name ?? '',
  );

  // Đổi ngôn ngữ: xóa ngay danh sách cũ để không còn tên, slug của ngôn ngữ trước trong lúc chờ
  readonly categories = toSignal(
    this.language$.pipe(
      switchMap(() =>
        this.publicApi.categories().pipe(
          catchError(() => of<PublicCategory[]>([])),
          startWith<PublicCategory[]>([]),
        ),
      ),
    ),
    { initialValue: [] as PublicCategory[] },
  );

  constructor() {
    // Từ khóa và trang đi chung một giá trị: tìm từ khóa mới khi đang ở trang 3 chỉ gọi API một lần
    const query$ = this.route.queryParamMap.pipe(
      map((params) => ({
        q: params.has('q') ? normalizeKeyword(params.get('q') ?? '') : null,
        page: pageFromParam(params.get('page')),
      })),
      distinctUntilChanged((a, b) => a.q === b.q && a.page === b.page),
    );

    combineLatest([
      query$,
      this.language$,
      this.retry$.pipe(startWith(undefined)),
    ])
      .pipe(
        switchMap(([{ q, page }]) => {
          this.keyword.set(q ?? '');
          if (q === null || !isValidKeyword(q)) {
            this.show(q === null ? 'idle' : 'invalid');
            return of(null);
          }
          this.status.set('loading');
          return this.searchService.posts(q, page).pipe(
            map((result) => ({ page, result })),
            catchError((err: unknown) => {
              // Lỗi mạng, 5xx: errorInterceptor đã hiện toast
              if (isClientError(err)) this.toast.error(errorKey(err.code));
              return of({ page, result: null });
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((response) => {
        if (!response) return;
        const { page, result } = response;
        if (!result) {
          this.show('failed');
          return;
        }
        // ?page= vượt trang cuối (sửa tay URL): về trang cuối, thay URL như trang chủ
        const last = result.meta.totalPages;
        if (result.items.length === 0 && last > 0 && page > last) {
          void this.router.navigate([], {
            queryParams: { page: last > 1 ? last : null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
          return;
        }
        this.show('ready', result.items, result.meta);
      });
  }

  /** Từ khóa sai vẫn lên URL như ô tìm trên header, lỗi hiện theo `?q=` */
  onSubmit(event: Event, value: string): void {
    event.preventDefault();
    const q = normalizeKeyword(value);
    if (this.status() === 'failed' && q === this.keyword()) {
      this.retry$.next();
      return;
    }
    // Không giữ ?page= của từ khóa cũ
    void this.router.navigate([], { queryParams: { q } });
  }

  private show(
    status: SearchStatus,
    posts: PostCard[] = [],
    meta: PageMeta | null = null,
  ): void {
    this.status.set(status);
    this.posts.set(posts);
    this.meta.set(meta);
  }
}

/** Như backend: bỏ khoảng trắng hai đầu, đưa về NFC (chữ có dấu gõ kiểu tổ hợp đếm đúng số ký tự) */
function normalizeKeyword(value: string): string {
  return value.trim().normalize('NFC');
}

/** Đếm theo ký tự, không theo UTF-16: một emoji là 1 ký tự như `@Length` của backend */
function isValidKeyword(q: string): boolean {
  const length = [...q].length;
  return length >= SEARCH_MIN_LENGTH && length <= SEARCH_MAX_LENGTH;
}
