import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  Observable,
  Subject,
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  merge,
  of,
  skip,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import {
  PageMeta,
  isApiError,
  isClientError,
  pageFromParam,
} from '../../core/api';
import { errorKey } from '../../core/i18n/error-key';
import { LanguageService } from '../../core/i18n/language.service';
import { PageTitle } from '../../core/i18n/page-title.service';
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
import { ErrorPageComponent } from '../errors/error-page.component';
import { CategoryDetail } from './categories.models';
import { CategoriesService } from './categories.service';

export type CategoryState =
  | { status: 'loading' }
  | { status: 'ready'; category: CategoryDetail }
  | { status: 'not-found' }
  | { status: 'failed' };

/**
 * Bài theo danh mục `/categories/:slug` (UC07, C3), markup theo `html/public/category.html`.
 * Phần danh sách và sidebar làm như trang chủ (C2): trang đọc từ `?page=`, đổi ngôn ngữ thì tải lại.
 * Slug sai: màn 404 tại chỗ, giữ URL. Đổi ngôn ngữ: chuyển sang slug của danh mục ở ngôn ngữ mới
 * (docs/phase-4-frontend.md mục 3.4).
 * Lỗi: mạng, 5xx thì errorInterceptor hiện toast; 4xx (429...) thì màn hiện toast `error.<code>`.
 */
@Component({
  selector: 'app-category-page',
  imports: [
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    PostCardComponent,
    PostCardSkeletonComponent,
    PaginationComponent,
    EmptyStateComponent,
    ErrorPageComponent,
    PublicAsideComponent,
  ],
  templateUrl: './category-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly categoriesService = inject(CategoriesService);
  private readonly publicApi = inject(PublicService);
  private readonly language = inject(LanguageService);
  private readonly pageTitle = inject(PageTitle);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);

  /** Tham số route `:slug` (withComponentInputBinding) */
  readonly slug = input.required<string>();

  readonly state = signal<CategoryState>({ status: 'loading' });
  /** Danh mục đã tải xong, `null` khi đang tải, 404, lỗi */
  readonly category = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.category : null;
  });

  readonly postsLoading = signal(true);
  /** Lần tải gần nhất lỗi: không hiện "chưa có bài" (đã có toast, xem chú thích của class) */
  readonly postsFailed = signal(false);
  readonly posts = signal<PostCard[]>([]);
  readonly meta = signal<PageMeta | null>(null);

  /** Tên ngôn ngữ đang chọn, cho câu "Chưa có bài viết Tiếng Việt nào trong danh mục này" */
  readonly languageName = computed(
    () =>
      this.language
        .languages()
        .find((lang) => lang.code === this.language.current())?.name ?? '',
  );

  /** Chip danh mục và khối "Danh mục" ở sidebar, tên theo ngôn ngữ đang chọn (như trang chủ) */
  readonly categories = toSignal(
    toObservable(this.language.current).pipe(
      switchMap(() =>
        this.publicApi.categories().pipe(
          catchError(() => of<PublicCategory[]>([])),
          startWith<PublicCategory[]>([]),
        ),
      ),
    ),
    { initialValue: [] as PublicCategory[] },
  );

  /** Tải lại slug đang mở mà không đổi URL (đổi ngôn ngữ, slug giống nhau ở hai ngôn ngữ) */
  private readonly reload$ = new Subject<void>();

  constructor() {
    const slug$ = merge(
      toObservable(this.slug),
      this.reload$.pipe(map(() => this.slug())),
    );

    slug$
      .pipe(
        switchMap((slug) => this.load(slug)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.state.set(state);
        this.updateTitle(state);
      });

    const page$ = this.route.queryParamMap.pipe(
      map((params) => pageFromParam(params.get('page'))),
      distinctUntilChanged(),
    );

    combineLatest([slug$, page$])
      .pipe(
        tap(() => this.postsLoading.set(true)),
        switchMap(([slug, page]) =>
          this.categoriesService.posts(slug, page).pipe(
            map((result) => ({ page, result })),
            catchError((err: unknown) => {
              // 404: slug sai, màn 404 do request chi tiết danh mục hiện
              if (!isApiError(err) || err.status !== 404) {
                this.toastClientError(err);
              }
              return of({ page, result: null });
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, result }) => {
        // ?page= vượt trang cuối (sửa tay URL): về trang cuối, thay URL như trang chủ
        const last = result?.meta.totalPages ?? 0;
        if (result && result.items.length === 0 && last > 0 && page > last) {
          void this.router.navigate([], {
            queryParams: { page: last > 1 ? last : null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
          return;
        }
        this.postsLoading.set(false);
        this.postsFailed.set(result === null);
        this.posts.set(result?.items ?? []);
        this.meta.set(result?.meta ?? null);
        // Đổi ?page= thì router đặt lại <title> (route không khai báo title): đặt lại tên danh mục
        const category = this.category();
        if (category) this.pageTitle.set(category.name);
      });

    // Bỏ lần phát đầu (ngôn ngữ lúc mở trang), chỉ theo các lần đổi sau
    toObservable(this.language.current)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe((code) => this.followLanguage(code));
  }

  private load(slug: string): Observable<CategoryState> {
    return this.categoriesService.detail(slug).pipe(
      map((category): CategoryState => ({ status: 'ready', category })),
      catchError((err: unknown) => {
        if (isApiError(err) && err.status === 404) {
          return of<CategoryState>({ status: 'not-found' });
        }
        // Request danh sách bài cùng lỗi (429) thì ToastService không hiện trùng
        this.toastClientError(err);
        return of<CategoryState>({ status: 'failed' });
      }),
      startWith<CategoryState>({ status: 'loading' }),
    );
  }

  /**
   * Sau khi đổi ngôn ngữ (cách làm giống chi tiết bài, A3):
   * - Danh mục có slug ở ngôn ngữ mới: chuyển sang slug đó; slug trùng thì tải lại tại chỗ.
   * - Không có: về trang chủ.
   * - Chưa tải xong (đang tải, 404, lỗi): tải lại slug đang mở bằng ngôn ngữ mới.
   * `replaceUrl`: Back về slug cũ sẽ gọi slug đó bằng ngôn ngữ mới và nhận 404.
   */
  private followLanguage(code: string): void {
    const category = this.category();
    if (!category) {
      this.reload$.next();
      return;
    }
    const translation = category.translations.find((t) => t.code === code);
    if (!translation) {
      void this.router.navigateByUrl('/', { replaceUrl: true });
    } else if (translation.slug === this.slug()) {
      this.reload$.next();
    } else {
      void this.router.navigate(['/categories', translation.slug], {
        replaceUrl: true,
      });
    }
  }

  /** Lỗi 4xx không có toast của errorInterceptor (chỉ hiện cho lỗi mạng, 5xx): hiện ở đây */
  private toastClientError(err: unknown): void {
    if (isClientError(err)) this.toast.error(errorKey(err.code));
  }

  private updateTitle(state: CategoryState): void {
    if (state.status === 'ready') {
      this.pageTitle.set(state.category.name);
    } else if (state.status === 'not-found') {
      this.pageTitle.set(this.translate.instant('error.not_found_title'));
    }
  }
}
