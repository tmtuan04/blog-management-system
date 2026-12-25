import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ToastService } from './toast.service';

/**
 * Hiện hàng đợi của ToastService (C1), markup theo khối toast của html/admin/posts.html.
 * Đặt một lần trong AppComponent.
 *
 * Trình đọc màn hình chỉ đọc chắc chắn khi vùng aria-live có sẵn rồi nội dung mới đổi, nên hai vùng
 * (lỗi: assertive; thành công, thông báo: polite) luôn được render, toast chỉ chèn vào trong. Hai vùng không gắn
 * `role` để không lẫn với `getByRole('alert' | 'status')` của từng màn.
 * `aria-relevant="additions"`: đổi ngôn ngữ hay đóng toast không đọc lại.
 */
@Component({
  selector: 'app-toast',
  imports: [TranslatePipe],
  template: `
    <div class="toast-container position-fixed top-0 end-0 p-3">
      <div
        class="toast-container position-static"
        [class.mb-3]="errors().length > 0 && notices().length > 0"
        aria-live="assertive"
        aria-relevant="additions"
      >
        @for (toast of errors(); track toast.id) {
          <div
            class="toast show"
            aria-atomic="true"
            (mouseenter)="toasts.pause(toast.id, 'hover')"
            (mouseleave)="toasts.resume(toast.id, 'hover')"
            (focusin)="toasts.pause(toast.id, 'focus')"
            (focusout)="toasts.resume(toast.id, 'focus')"
          >
            <div class="toast-header">
              <i
                class="bi bi-exclamation-circle-fill toast__icon toast__icon--error me-2"
                aria-hidden="true"
              ></i>
              <strong class="me-auto">{{ 'common.error' | translate }}</strong>
              <button
                type="button"
                class="btn-close"
                [attr.aria-label]="'common.close' | translate"
                (click)="toasts.dismiss(toast.id)"
              ></button>
            </div>
            <div class="toast-body">
              {{ toast.key | translate: toast.params }}
            </div>
          </div>
        }
      </div>
      <div
        class="toast-container position-static"
        aria-live="polite"
        aria-relevant="additions"
      >
        @for (toast of notices(); track toast.id) {
          <div
            class="toast show"
            aria-atomic="true"
            (mouseenter)="toasts.pause(toast.id, 'hover')"
            (mouseleave)="toasts.resume(toast.id, 'hover')"
            (focusin)="toasts.pause(toast.id, 'focus')"
            (focusout)="toasts.resume(toast.id, 'focus')"
          >
            <div class="toast-header">
              @if (toast.type === 'info') {
                <i
                  class="bi bi-info-circle-fill toast__icon toast__icon--info me-2"
                  aria-hidden="true"
                ></i>
                <strong class="me-auto">{{
                  'common.notice' | translate
                }}</strong>
              } @else {
                <i
                  class="bi bi-check-circle-fill toast__icon me-2"
                  aria-hidden="true"
                ></i>
                <strong class="me-auto">{{
                  'common.success' | translate
                }}</strong>
              }
              <button
                type="button"
                class="btn-close"
                [attr.aria-label]="'common.close' | translate"
                (click)="toasts.dismiss(toast.id)"
              ></button>
            </div>
            <div class="toast-body">
              {{ toast.key | translate: toast.params }}
            </div>
          </div>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  protected readonly toasts = inject(ToastService);
  protected readonly errors = computed(() =>
    this.toasts.toasts().filter((toast) => toast.type === 'error'),
  );
  /** Thành công và thông báo `info`: cùng vùng polite, theo thứ tự hiện */
  protected readonly notices = computed(() =>
    this.toasts.toasts().filter((toast) => toast.type !== 'error'),
  );
}
