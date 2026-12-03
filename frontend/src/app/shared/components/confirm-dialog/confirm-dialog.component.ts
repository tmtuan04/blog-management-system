import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injectable,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgbActiveModal, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { ApiError, isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { SubmitButtonComponent } from '../submit-button/submit-button.component';

export interface ConfirmOptions {
  /** Key dịch của tiêu đề, ví dụ `admin.posts.delete_title` */
  title: string;
  /** Key dịch của câu cảnh báo */
  message?: string;
  /** Tham số dịch của tiêu đề và câu cảnh báo */
  params?: Record<string, unknown>;
  /** Tên của thứ sắp bị tác động (tiêu đề bài, tên danh mục), hiện đậm phía trên câu cảnh báo, không dịch */
  subject?: string;
  /** Key dịch của nút xác nhận. Mặc định `common.delete` */
  confirmText?: string;
  /** Key dịch của nút khi đang chạy `action`. Mặc định `common.deleting` */
  loadingText?: string;
  /** Nút đỏ (`btn-danger`). Mặc định `true`; `false` thì `btn-primary` */
  danger?: boolean;
  /**
   * Việc cần làm khi bấm xác nhận (thường là request xóa): Observable chưa subscribe, hoặc hàm trả Observable
   * (`() => this.service.remove(id)`, gọi mỗi lần bấm). Có `action` thì modal giữ mở, nút có spinner
   * đến khi xong. Lỗi 4xx hiện ngay trong hộp (`errorMessage` hoặc `error.<code>`), modal giữ mở để thử lại
   * hoặc hủy; lỗi mạng, 5xx đã có toast của errorInterceptor.
   */
  action?: Observable<unknown> | (() => Observable<unknown>);
  /** Key dịch riêng cho lỗi của `action`; trả `null` thì dùng `error.<code>` */
  errorMessage?: (error: ApiError) => string | null;
}

/**
 * Hộp xác nhận (khối `confirm-dialog` của `html/admin/posts.html`, docs/phase-4-frontend.md mục 3.7).
 *
 * @example
 * const deleted = await this.confirm.open({
 *   title: 'admin.posts.delete_title',
 *   message: 'admin.posts.delete_warning',
 *   subject: post.title,
 *   action: this.postsService.delete(post.id),
 * });
 * if (deleted) { this.toast.success('admin.posts.deleted'); this.reload(); }
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly modal = inject(NgbModal);

  /** `true` khi đã xác nhận (và `action` đã chạy xong), `false` khi hủy, đóng, bấm ra ngoài */
  open(options: ConfirmOptions): Promise<boolean> {
    let busy = false;
    const ref = this.modal.open(ConfirmDialogComponent, {
      centered: true,
      ariaLabelledBy: 'confirmDialogTitle',
      // Đang chạy action thì không cho đóng bằng Esc hay bấm ra ngoài
      beforeDismiss: () => !busy,
    });
    const dialog = ref.componentInstance as ConfirmDialogComponent;
    dialog.options.set(options);
    dialog.busyChange = (value) => (busy = value);
    return ref.result.then(
      () => true,
      () => false,
    );
  }
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [TranslatePipe, SubmitButtonComponent],
  template: `
    @let o = options();
    <div class="modal-header border-0 pb-0">
      <h2 class="modal-title fs-5" id="confirmDialogTitle">
        {{ o.title | translate: o.params }}
      </h2>
      <button
        type="button"
        class="btn-close"
        [attr.aria-label]="'common.close' | translate"
        [disabled]="busy()"
        (click)="modal.dismiss()"
      ></button>
    </div>
    <div class="modal-body">
      @if (error(); as error) {
        <div class="alert-inline mb-3" role="alert">
          <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
          <div>{{ error | translate }}</div>
        </div>
      }
      @if (o.subject) {
        <p class="fw-semibold mb-2">{{ o.subject }}</p>
      }
      @if (o.message) {
        <p class="text-body-secondary mb-0">
          {{ o.message | translate: o.params }}
        </p>
      }
    </div>
    <div class="modal-footer border-0 pt-0">
      <button
        type="button"
        class="btn btn-outline-secondary"
        [disabled]="busy()"
        (click)="modal.dismiss()"
      >
        {{ 'common.cancel' | translate }}
      </button>
      <button
        type="button"
        class="btn"
        [class.btn-danger]="o.danger !== false"
        [class.btn-primary]="o.danger === false"
        appSubmitButton
        [loading]="busy()"
        [loadingText]="o.loadingText ?? 'common.deleting'"
        (click)="confirm()"
      >
        {{ o.confirmText ?? 'common.delete' | translate }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  protected readonly modal = inject(NgbActiveModal);
  private readonly destroyRef = inject(DestroyRef);

  readonly options = signal<ConfirmOptions>({ title: '' });
  /** ConfirmService đọc để chặn Esc / bấm ra ngoài khi đang chạy */
  busyChange: (busy: boolean) => void = () => undefined;

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected confirm(): void {
    const { action, errorMessage } = this.options();
    if (!action) {
      this.modal.close(true);
      return;
    }
    if (this.busy()) return;
    this.setBusy(true);
    this.error.set(null);
    const request$ = typeof action === 'function' ? action() : action;
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      complete: () => {
        this.setBusy(false);
        this.modal.close(true);
      },
      error: (err: unknown) => {
        this.setBusy(false);
        if (!isApiError(err) || err.status === 0 || err.status >= 500) return;
        this.error.set(errorMessage?.(err) ?? errorKey(err.code));
      },
    });
  }

  private setBusy(busy: boolean): void {
    this.busy.set(busy);
    this.busyChange(busy);
  }
}
