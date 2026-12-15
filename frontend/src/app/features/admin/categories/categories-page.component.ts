import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
  NgbModal,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Subject,
  catchError,
  combineLatest,
  debounceTime,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { PageMeta } from '../../../core/api';
import { LanguageService } from '../../../core/i18n/language.service';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { SEARCH_DEBOUNCE_MS } from '../admin-search';
import { AdminCategory } from './admin-categories.models';
import { queryFromParams } from './admin-categories.query';
import { AdminCategoriesService } from './admin-categories.service';
import { CategoryFormModalComponent } from './category-form-modal.component';
import { CategoryInUseModalComponent } from './category-in-use-modal.component';

/**
 * Màn quản lý danh mục `/admin/categories` (UC15, việc B3), markup theo `html/admin/categories.html`,
 * cách làm theo màn mẫu `/admin/posts` (query string là nguồn duy nhất của ô tìm và trang) và
 * `/admin/languages` (modal thêm/sửa, hộp "không thể xóa").
 *
 * Mỗi ngôn ngữ đang hoạt động là một cột tên, ngôn ngữ mặc định đứng đầu. API trả cả tên ở ngôn ngữ đã tắt,
 * nhưng cột chỉ theo `LanguageService.languages()` (chỉ ngôn ngữ đang hoạt động).
 */
@Component({
  selector: 'app-categories-page',
  imports: [
    RouterLink,
    TranslatePipe,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    EmptyStateComponent,
    PaginationComponent,
  ],
  templateUrl: './categories-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoriesPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AdminCategoriesService);
  private readonly language = inject(LanguageService);
  private readonly modals = inject(NgbModal);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly skeletonRows = [1, 2, 3, 4, 5];

  /** Từ khóa và trang đang áp dụng, đọc từ URL */
  readonly query = toSignal(
    this.route.queryParamMap.pipe(map(queryFromParams)),
    { requireSync: true },
  );
  readonly searching = computed(() => !!this.query().q);

  readonly loading = signal(true);
  readonly items = signal<AdminCategory[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  /** Lần tải gần nhất lỗi (mạng, 5xx: errorInterceptor đã hiện toast): không hiện bảng, không hiện "chưa có" */
  readonly failed = signal(false);

  /** Cột tên: ngôn ngữ đang hoạt động, mặc định đứng đầu */
  readonly languages = this.language.languages;
  readonly defaultLanguage = this.language.defaultLanguage;

  /** Chữ trong ô tìm, theo `q` trên URL khi URL đổi từ nơi khác (Back, "Xóa tìm kiếm") */
  readonly searchText = linkedSignal<string, string>({
    source: () => this.query().q ?? '',
    computation: (q, previous) =>
      previous && normalizeSearch(previous.value) === q ? previous.value : q,
  });
  /** Tải lại trang hiện tại mà không đổi URL (sau khi thêm, sửa, xóa) */
  private readonly reload$ = new Subject<void>();
  private readonly searchInput$ = new Subject<string>();

  constructor() {
    combineLatest([
      this.route.queryParamMap,
      this.reload$.pipe(startWith(undefined)),
    ])
      .pipe(
        map(([params]) => queryFromParams(params)),
        tap(() => this.loading.set(true)),
        switchMap((query) =>
          this.service.list(query).pipe(
            // Bắt lỗi trong switchMap để luồng không dừng: đổi trang sau đó vẫn tải được
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        // Trang vượt quá trang cuối (URL sửa tay, hoặc vừa xóa dòng cuối của trang cuối): về trang cuối,
        // thay URL hiện tại để nút Back không quay lại trang rỗng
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
        } else {
          // Không giữ kết quả cũ dưới bộ lọc hoặc trang mới
          this.items.set([]);
          this.meta.set(null);
        }
      });

    this.searchInput$
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed())
      .subscribe((value) => this.applySearch(value));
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

  /** Nút "Xóa tìm kiếm" khi không có danh mục khớp */
  clearSearch(): void {
    void this.router.navigate([], { relativeTo: this.route });
  }

  openCreate(): void {
    this.openForm(null);
  }

  openEdit(category: AdminCategory): void {
    this.openForm(category);
  }

  /**
   * Còn bài viết thì không gọi API xóa, chỉ giải thích (UC15). Không còn thì xác nhận rồi xóa; 409
   * `CATEGORY_IN_USE` (có người vừa thêm bài) hiện `error.category_in_use` ngay trong hộp.
   * Xóa xong: toast, tải lại trang hiện tại (trang trống thì lùi một trang).
   */
  async remove(category: AdminCategory): Promise<void> {
    const name = this.displayName(category);
    if (category.postCount > 0) {
      const ref = this.modals.open(CategoryInUseModalComponent, {
        centered: true,
        ariaLabelledBy: 'categoryInUseTitle',
      });
      (ref.componentInstance as CategoryInUseModalComponent).category.set({
        name,
        postCount: category.postCount,
      });
      await ref.result.catch(() => undefined);
      return;
    }
    const deleted = await this.confirm.open({
      title: 'admin.categories.delete_title',
      message: 'admin.categories.delete_warning',
      subject: name,
      action: () => this.service.remove(category.id),
    });
    if (!deleted) return;
    this.toast.success('admin.categories.delete_success', { name });
    this.reload$.next();
  }

  /** Tên ở một ngôn ngữ, `null` nếu chưa có (hiện chữ xám "Chưa có, dùng: ...") */
  translationOf(category: AdminCategory, code: string) {
    return category.translations.find((t) => t.code === code) ?? null;
  }

  /** Tên theo ngôn ngữ mặc định, dùng cho ô "Chưa có, dùng:", tiêu đề hộp xác nhận và toast */
  displayName(category: AdminCategory): string {
    const code = this.defaultLanguage()?.code;
    return (
      (code && this.translationOf(category, code)?.name) ||
      category.translations[0]?.name ||
      ''
    );
  }

  /**
   * Slug cho "Xem trên blog": slug ở ngôn ngữ đang chọn, chưa có tên ở ngôn ngữ đó thì dùng slug của ngôn ngữ
   * mặc định (giống `GET /categories/:slug`). `null` thì ẩn mục này.
   */
  blogSlug(category: AdminCategory): string | null {
    const current = this.translationOf(category, this.language.current());
    const fallback = this.defaultLanguage()
      ? this.translationOf(category, this.defaultLanguage()!.code)
      : null;
    return (current ?? fallback ?? category.translations[0])?.slug ?? null;
  }

  private openForm(category: AdminCategory | null): void {
    const ref = this.modals.open(CategoryFormModalComponent, {
      centered: true,
      ariaLabelledBy: 'categoryFormTitle',
    });
    (ref.componentInstance as CategoryFormModalComponent).open(category);
    void ref.result.then(
      (saved: AdminCategory) => {
        this.toast.success(
          category
            ? 'admin.categories.update_success'
            : 'admin.categories.create_success',
          { name: this.displayName(saved) },
        );
        this.reload$.next();
      },
      () => undefined,
    );
  }

  /** Trim, tối đa 100 ký tự như backend; không đổi so với URL thì thôi */
  private applySearch(value: string): void {
    const q = normalizeSearch(value);
    if (q !== (this.query().q ?? ''))
      this.navigate({ q: q || null, page: null });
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

/** API trả trang rỗng vì `page` lớn hơn trang cuối (và vẫn còn dữ liệu ở trang trước) */
function isPastLastPage(count: number, meta: PageMeta): boolean {
  return count === 0 && meta.totalPages > 0 && meta.page > meta.totalPages;
}

function normalizeSearch(value: string): string {
  return value.trim().slice(0, 100);
}
