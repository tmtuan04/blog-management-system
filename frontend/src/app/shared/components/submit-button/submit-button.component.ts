import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  input,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Nút gửi có trạng thái đang gửi (phase 2: `spinner-border-sm` + "Đang lưu..."). Đang gửi thì khóa nút,
 * không khóa cả form, không gửi hai lần (docs/phase-4-frontend.md mục 3.9).
 *
 * Gắn lên chính thẻ `<button>` để giữ `type`, `form`, class của phase 2.
 *
 * @example
 * <button type="submit" class="btn btn-primary w-100 mt-2" appSubmitButton
 *   [loading]="loading()" loadingText="auth.logging_in">{{ 'auth.login' | translate }}</button>
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- gắn lên <button> có sẵn, không bọc thêm thẻ
  selector: 'button[appSubmitButton]',
  imports: [TranslatePipe],
  host: {
    '[disabled]': 'loading() || disabled()',
    '[attr.aria-busy]': 'loading() || null',
  },
  template: `
    @if (loading()) {
      <span
        class="spinner-border spinner-border-sm me-2"
        aria-hidden="true"
      ></span>
      <!-- Không role="status" như demo-state.js phase 2: chữ trong role đó không tính vào tên của nút,
           nút đang gửi sẽ không có tên với trình đọc màn hình -->
      <span>{{ loadingText() | translate }}</span>
    } @else {
      <ng-content />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmitButtonComponent {
  readonly loading = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Key dịch của chữ khi đang gửi */
  readonly loadingText = input('common.saving');
}
