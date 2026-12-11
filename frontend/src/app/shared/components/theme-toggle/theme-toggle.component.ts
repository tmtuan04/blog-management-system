import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ThemeService } from '../../../core/theme/theme.service';

let nextId = 0;

/**
 * Nút đổi sáng/tối (UC10). Icon đổi bằng CSS theo data-bs-theme (_theme-toggle.scss).
 * - `<app-theme-toggle />`: nút icon trên header public, auth, admin, thanh soạn bài.
 * - `<app-theme-toggle variant="switch" />`: switch "Giao diện tối" trong offcanvas mobile.
 */
@Component({
  selector: 'app-theme-toggle',
  imports: [TranslatePipe],
  template: `
    @if (variant() === 'switch') {
      <div class="form-check form-switch">
        <input
          class="form-check-input"
          type="checkbox"
          role="switch"
          [id]="id"
          [checked]="theme.isDark()"
          (change)="theme.toggle()"
        />
        <label class="form-check-label" [for]="id">{{
          'common.dark_mode' | translate
        }}</label>
      </div>
    } @else {
      <button
        type="button"
        class="icon-btn theme-toggle"
        [attr.aria-pressed]="theme.isDark()"
        [attr.aria-label]="'common.dark_mode' | translate"
        (click)="theme.toggle()"
      >
        <i class="bi bi-moon theme-toggle__icon--moon" aria-hidden="true"></i>
        <i class="bi bi-sun theme-toggle__icon--sun" aria-hidden="true"></i>
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeToggleComponent {
  readonly variant = input<'button' | 'switch'>('button');
  protected readonly theme = inject(ThemeService);
  protected readonly id = `themeSwitch${nextId++}`;
}
