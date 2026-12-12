import {
  ChangeDetectionStrategy,
  Component,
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
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
  tap,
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
import { HomeService } from './home.service';

/**
 * Trang chủ `/` (UC05, C2), markup theo `html/public/index.html`.
 * Danh sách bài, "Đọc nhiều nhất", danh mục đều theo ngôn ngữ đang chọn: đổi ngôn ngữ thì tự tải lại.
 * Trang hiện tại đọc từ `?page=` để tải lại trang và nút Back giữ đúng trang.
 */
@Component({
  selector: 'app-home-page',
  imports: [
    RouterLink,
    TranslatePipe,
    PostCardComponent,
    PostCardSkeletonComponent,
    PaginationComponent,
    EmptyStateComponent,
    PublicAsideComponent,
  ],
  templateUrl: './home-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly home = inject(HomeService);
  private readonly publicApi = inject(PublicService);
  private readonly language = inject(LanguageService);
  private readonly toast = inject(ToastService);

  private readonly language$ = toObservable(this.language.current);

  readonly loading = signal(true);
  /**
   * Lần tải gần nhất lỗi: không hiện "chưa có bài". Lỗi mạng, 5xx: errorInterceptor đã hiện toast;
   * lỗi 4xx (429, 400): component hiện toast `error.<code>`.
   */
  readonly failed = signal(false);
  readonly posts = signal<PostCard[]>([]);
  readonly meta = signal<PageMeta | null>(null);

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
    const page$ = this.route.queryParamMap.pipe(
      map((params) => pageFromParam(params.get('page'))),
      // Đổi query param khác (utm_source...) thì không tải lại
      distinctUntilChanged(),
    );

    // Đổi trang hoặc đổi ngôn ngữ: tải lại danh sách. switchMap hủy request cũ còn đang chờ.
    combineLatest([page$, this.language$])
      .pipe(
        tap(() => this.loading.set(true)),
        switchMap(([page]) =>
          this.home.latest(page).pipe(
            map((result) => ({ page, result })),
            catchError((err: unknown) => {
              this.toastClientError(err);
              return of({ page, result: null });
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, result }) => {
        // ?page= vượt quá trang cuối (sửa tay URL): về trang cuối, thay URL để Back không quay lại trang rỗng.
        // Chỉ chuyển khi trang cuối nhỏ hơn trang hiện tại: trang cuối trùng URL thì router không phát lại
        // và skeleton quay mãi; còn trang trong khoảng mà rỗng (cache total cũ) thì hiện trạng thái rỗng.
        const last = result?.meta.totalPages ?? 0;
        if (result && result.items.length === 0 && last > 0 && page > last) {
          void this.router.navigate([], {
            queryParams: { page: last > 1 ? last : null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
          return;
        }
        this.loading.set(false);
        this.failed.set(result === null);
        this.posts.set(result?.items ?? []);
        this.meta.set(result?.meta ?? null);
      });
  }

  /** Lỗi 4xx không có toast của errorInterceptor (chỉ hiện cho lỗi mạng, 5xx): hiện ở đây */
  private toastClientError(err: unknown): void {
    if (isClientError(err)) this.toast.error(errorKey(err.code));
  }
}
