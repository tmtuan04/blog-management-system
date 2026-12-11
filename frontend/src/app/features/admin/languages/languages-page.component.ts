import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
  NgbModal,
  NgbTooltip,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of } from 'rxjs';
import { ApiError, isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { LanguageService } from '../../../core/i18n/language.service';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { AdminLanguage } from './admin-languages.models';
import { AdminLanguagesService } from './admin-languages.service';
import { LanguageFormModalComponent } from './language-form-modal.component';
import { LanguageInUseModalComponent } from './language-in-use-modal.component';

/**
 * Màn quản lý ngôn ngữ `/admin/languages` (UC16, việc B2), markup theo `html/admin/languages.html`,
 * cách làm theo màn mẫu `/admin/posts`. Không phân trang, không bộ lọc, không có trạng thái "chưa có":
 * luôn có ít nhất ngôn ngữ mặc định.
 *
 * Sau mỗi thao tác ghi: tải lại bảng và `LanguageService.reload()` để bộ chọn trên header cập nhật ngay.
 */
@Component({
  selector: 'app-languages-page',
  imports: [
    TranslatePipe,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    NgbTooltip,
  ],
  templateUrl: './languages-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguagesPageComponent {
  private readonly service = inject(AdminLanguagesService);
  private readonly languageService = inject(LanguageService);
  private readonly modals = inject(NgbModal);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly skeletonRows = [1, 2, 3];
  readonly loading = signal(true);
  readonly items = signal<AdminLanguage[]>([]);
  /** Lần tải gần nhất lỗi (mạng, 5xx: errorInterceptor đã hiện toast): không hiện bảng */
  readonly failed = signal(false);
  /** Ngôn ngữ đang chờ API (bật/tắt, đặt mặc định): khóa dòng đó để không gửi hai lần */
  readonly pendingId = signal<number | null>(null);

  constructor() {
    this.load();
  }

  openCreate(): void {
    this.openForm(null);
  }

  openEdit(language: AdminLanguage): void {
    this.openForm(language);
  }

  /**
   * Switch "Hoạt động". Switch là ô của trình duyệt nên đặt lại đúng trạng thái đang lưu ngay,
   * rồi mới gọi API; thành công thì bảng tải lại và switch đổi theo dữ liệu, lỗi thì switch giữ nguyên.
   */
  toggleActive(language: AdminLanguage, event: Event): void {
    const input = event.target as HTMLInputElement;
    const next = input.checked;
    input.checked = language.isActive;
    if (this.pendingId() !== null || language.isDefault) return;
    this.run(this.service.update(language.id, { isActive: next }), () =>
      this.toast.success(
        next
          ? 'admin.languages.enable_success'
          : 'admin.languages.disable_success',
        { name: language.name },
      ),
    );
  }

  setDefault(language: AdminLanguage): void {
    if (this.pendingId() !== null) return;
    this.pendingId.set(language.id);
    this.run(this.service.setDefault(language.id), () =>
      this.toast.success('admin.languages.default_success', {
        name: language.name,
      }),
    );
  }

  /**
   * Còn bản dịch bài viết thì không gọi API xóa, chỉ giải thích và gợi ý tắt (UC16). Không còn thì xác nhận
   * rồi xóa; 409 `LANGUAGE_IN_USE` (có người vừa thêm bản dịch) hiện `error.language_in_use` ngay trong hộp.
   */
  async remove(language: AdminLanguage): Promise<void> {
    if (language.postTranslationCount > 0) {
      const ref = this.modals.open(LanguageInUseModalComponent, {
        centered: true,
        ariaLabelledBy: 'languageInUseTitle',
      });
      (ref.componentInstance as LanguageInUseModalComponent).language.set(
        language,
      );
      await ref.result.catch(() => undefined);
      return;
    }
    const deleted = await this.confirm.open({
      title: 'admin.languages.delete_title',
      message: 'admin.languages.delete_warning',
      subject: `${language.name} (${language.code})`,
      action: () => this.service.remove(language.id),
    });
    if (!deleted) return;
    this.toast.success('admin.languages.delete_success', {
      name: language.name,
    });
    this.afterChange();
  }

  private openForm(language: AdminLanguage | null): void {
    const ref = this.modals.open(LanguageFormModalComponent, {
      centered: true,
      ariaLabelledBy: 'languageFormTitle',
    });
    (ref.componentInstance as LanguageFormModalComponent).open(language);
    void ref.result.then(
      (saved: AdminLanguage) => {
        this.toast.success(
          language
            ? 'admin.languages.update_success'
            : 'admin.languages.create_success',
          { name: saved.name },
        );
        this.afterChange();
      },
      () => undefined,
    );
  }

  /** Chạy một thao tác ghi: thành công thì báo và tải lại; lỗi 4xx hiện toast `error.<code>` */
  private run(request$: Observable<unknown>, onSuccess: () => void): void {
    this.pendingId.set(this.pendingId() ?? -1);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.pendingId.set(null);
        onSuccess();
        this.afterChange();
      },
      error: (err: unknown) => {
        this.pendingId.set(null);
        if (!isApiError(err) || err.status === 0 || err.status >= 500) return;
        this.toast.error(errorKey((err as ApiError).code));
        // Dữ liệu có thể đã cũ (ngôn ngữ bị xóa ở nơi khác): tải lại để bảng đúng
        this.load();
      },
    });
  }

  private afterChange(): void {
    this.load();
    void this.languageService.reload();
  }

  private load(): void {
    this.loading.set(true);
    this.service
      .list()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((languages) => {
        this.loading.set(false);
        this.failed.set(languages === null);
        if (languages) this.items.set(languages);
      });
  }
}
