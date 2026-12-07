import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ToastService } from './toast.service';

/**
 * Hiện hàng đợi của ToastService (C1), markup theo khối toast của html/admin/posts.html.
 * Đặt một lần trong AppComponent.
 */
@Component({
  selector: 'app-toast',
  imports: [TranslatePipe],
  template: `
    <div class="toast-container position-fixed top-0 end-0 p-3">
      @for (toast of toasts.toasts(); track toast.id) {
        @let isError = toast.type === 'error';
        <div
          class="toast show"
          [attr.role]="isError ? 'alert' : 'status'"
          [attr.aria-live]="isError ? 'assertive' : 'polite'"
          aria-atomic="true"
        >
          <div class="toast-header">
            @if (isError) {
              <i
                class="bi bi-exclamation-circle-fill toast__icon toast__icon--error me-2"
                aria-hidden="true"
              ></i>
              <strong class="me-auto">{{ 'common.error' | translate }}</strong>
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  protected readonly toasts = inject(ToastService);
}
