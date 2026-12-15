import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
  NgbModal,
  NgbModalRef,
  NgbTooltip,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Observable,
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
import { PageMeta, isClientError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { RoleCode } from '../../../core/models/auth-user.model';
import { AvatarComponent } from '../../../shared/components/avatar/avatar.component';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { SEARCH_DEBOUNCE_MS } from '../admin-search';
import { AdminUser, USER_ROLES } from './admin-users.models';
import { queryFromParams } from './admin-users.query';
import { AdminUsersService } from './admin-users.service';
import { UserCreateModalComponent } from './user-create-modal.component';

/**
 * Màn quản lý người dùng `/admin/users` (UC14, việc B4), markup theo `html/admin/users.html`,
 * cách làm theo màn mẫu `/admin/posts` (query string là nguồn duy nhất của ô tìm, bộ lọc và trang) và
 * `/admin/languages` (thao tác theo dòng, modal).
 *
 * Hàng của chính mình (`isSelf`): khóa menu thao tác, có tooltip giải thích. Backend cũng chặn (400).
 * Hạ quyền hay khóa Super Admin hoạt động cuối cùng: 409 `LAST_SUPER_ADMIN`.
 */
@Component({
  selector: 'app-users-page',
  imports: [
    TranslatePipe,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    NgbTooltip,
    AvatarComponent,
    EmptyStateComponent,
    PaginationComponent,
    LocalDatePipe,
  ],
  templateUrl: './users-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AdminUsersService);
  private readonly modals = inject(NgbModal);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly skeletonRows = [1, 2, 3, 4, 5];
  readonly roles = USER_ROLES;

  /** Từ khóa, bộ lọc và trang đang áp dụng, đọc từ URL */
  readonly query = toSignal(
    this.route.queryParamMap.pipe(map(queryFromParams)),
    { requireSync: true },
  );
  /** Có từ khóa hoặc bộ lọc: danh sách rỗng nghĩa là "không khớp", không phải "chưa có người dùng" */
  readonly filtering = computed(() => {
    const { q, role, isActive } = this.query();
    return !!q || !!role || isActive !== undefined;
  });

  readonly loading = signal(true);
  readonly items = signal<AdminUser[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  /** Lần tải gần nhất lỗi (đã có toast): không hiện bảng, không hiện "rỗng" */
  readonly failed = signal(false);
  /** Id người dùng đang đổi vai trò hoặc khóa, để khóa các nút trong lúc chờ API */
  readonly pendingId = signal<number | null>(null);

  /** Chữ trong ô tìm, theo `q` trên URL khi URL đổi từ nơi khác (Back, "Xóa bộ lọc") */
  readonly searchText = linkedSignal<string, string>({
    source: () => this.query().q ?? '',
    computation: (q, previous) =>
      previous && normalizeSearch(previous.value) === q ? previous.value : q,
  });
  /** Tải lại trang hiện tại mà không đổi URL (sau khi tạo, đổi vai trò, khóa) */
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
            catchError((err: unknown) => {
              this.toastClientError(err);
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        // Trang vượt quá trang cuối (URL sửa tay): về trang cuối, thay URL hiện tại để Back không quay lại trang rỗng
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

  /** Chọn vai trò ở bộ lọc; chuỗi rỗng là "Tất cả vai trò". Đổi bộ lọc thì về trang 1 */
  onRoleFilter(value: string): void {
    this.navigate({ role: value || null, page: null });
  }

  /** Chọn trạng thái ở bộ lọc: `true` | `false` | rỗng (cả hai) */
  onStatusFilter(value: string): void {
    this.navigate({ isActive: value || null, page: null });
  }

  /** Nút "Xóa bộ lọc" khi không có người dùng khớp */
  clearFilters(): void {
    void this.router.navigate([], { relativeTo: this.route });
  }

  openCreate(): void {
    const ref: NgbModalRef = this.modals.open(UserCreateModalComponent, {
      centered: true,
      ariaLabelledBy: 'userCreateTitle',
      // Đang gửi thì không cho đóng (Esc, bấm ra ngoài): tài khoản có thể đã tạo mà danh sách không biết
      beforeDismiss: () =>
        !(ref.componentInstance as UserCreateModalComponent).saving(),
    });
    void ref.result.then(
      (created: AdminUser) => {
        this.toast.success('admin.users.create_success', {
          name: created.fullName,
        });
        this.reload$.next();
      },
      () => undefined,
    );
  }

  changeRole(user: AdminUser, role: RoleCode): void {
    if (user.isSelf || role === user.role || this.pendingId() !== null) return;
    this.run(user, this.service.changeRole(user.id, role), () =>
      this.toast.success('admin.users.role_success', { name: user.fullName }),
    );
  }

  /**
   * Khóa qua `confirm-dialog` có `action` (hộp giữ mở, nút có spinner): 409 `LAST_SUPER_ADMIN` hiện trong hộp,
   * hủy hộp thì không đổi gì. Xong thì toast và tải lại trang hiện tại.
   */
  async lock(user: AdminUser): Promise<void> {
    if (user.isSelf || this.pendingId() !== null) return;
    const locked = await this.confirm.open({
      title: 'admin.users.lock_title',
      message: 'admin.users.lock_warning',
      // Kèm email để không khóa nhầm người trùng tên
      subject: `${user.fullName} (${user.email})`,
      confirmText: 'admin.users.lock',
      loadingText: 'common.saving',
      action: () => this.service.setActive(user.id, false),
    });
    if (!locked) return;
    this.toast.success('admin.users.lock_success', { name: user.fullName });
    this.reload$.next();
  }

  /** Mở khóa không cần xác nhận: không mất dữ liệu, làm lại được bằng "Khóa tài khoản" */
  unlock(user: AdminUser): void {
    if (user.isSelf || this.pendingId() !== null) return;
    this.run(user, this.service.setActive(user.id, true), () =>
      this.toast.success('admin.users.unlock_success', { name: user.fullName }),
    );
  }

  private run(
    user: AdminUser,
    request$: Observable<unknown>,
    onSuccess: () => void,
  ): void {
    this.pendingId.set(user.id);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.pendingId.set(null);
        onSuccess();
        this.reload$.next();
      },
      error: (err: unknown) => {
        this.pendingId.set(null);
        if (!isClientError(err)) return;
        this.toastClientError(err);
        // Dữ liệu có thể đã cũ (vai trò đổi ở nơi khác): tải lại để bảng đúng
        this.reload$.next();
      },
    });
  }

  /** Lỗi 4xx hiện toast ở đây; lỗi mạng, 5xx đã có toast của errorInterceptor */
  private toastClientError(err: unknown): void {
    if (isClientError(err)) this.toast.error(errorKey(err.code));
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
