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
import { catchError, combineLatest, map, of, switchMap, tap } from 'rxjs';
import { PageMeta } from '../../core/api';
import { LanguageService } from '../../core/i18n/language.service';
import { PostCard } from '../../core/models/post-card.model';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import {
  PostCardComponent,
  PostCardSkeletonComponent,
} from '../../shared/components/post-card/post-card.component';
import { PublicCategory } from './home.models';
import { HomeService } from './home.service';

/** `?page=` trên URL: không phải số nguyên dương thì coi như trang 1 */
export function pageFromParam(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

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
  ],
  templateUrl: './home-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly home = inject(HomeService);
  private readonly language = inject(LanguageService);

  private readonly language$ = toObservable(this.language.current);

  readonly loading = signal(true);
  /** Lần tải gần nhất lỗi (mạng, 5xx): errorInterceptor đã hiện toast, không hiện "chưa có bài" */
  readonly failed = signal(false);
  readonly posts = signal<PostCard[]>([]);
  readonly meta = signal<PageMeta | null>(null);

  readonly popularLoading = signal(true);
  readonly popular = signal<PostCard[]>([]);

  readonly categories = toSignal(
    this.language$.pipe(
      switchMap(() =>
        this.home.categories().pipe(catchError(() => of<PublicCategory[]>([]))),
      ),
    ),
    { initialValue: [] as PublicCategory[] },
  );

  constructor() {
    const page$ = this.route.queryParamMap.pipe(
      map((params) => pageFromParam(params.get('page'))),
    );

    // Đổi trang hoặc đổi ngôn ngữ: tải lại danh sách. switchMap hủy request cũ còn đang chờ.
    combineLatest([page$, this.language$])
      .pipe(
        tap(() => this.loading.set(true)),
        switchMap(([page]) =>
          this.home.latest(page).pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        // ?page= vượt quá trang cuối (sửa tay URL): về trang cuối, thay URL để Back không quay lại trang rỗng
        if (result && result.items.length === 0 && result.meta.totalPages > 0) {
          const last = result.meta.totalPages;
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

    this.language$
      .pipe(
        tap(() => this.popularLoading.set(true)),
        switchMap(() =>
          this.home.popular().pipe(catchError(() => of<PostCard[]>([]))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((posts) => {
        this.popularLoading.set(false);
        this.popular.set(posts);
      });
  }
}
