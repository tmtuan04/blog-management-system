import { UpperCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import {
  NgbDropdown,
  NgbDropdownButtonItem,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../../core/i18n/language.service';

let nextId = 0;

/**
 * Bộ chọn ngôn ngữ (UC09): danh sách ngôn ngữ đang hoạt động, bấm một mục thì `language.use(code)`.
 * - `<app-language-switcher />`: nút `[VI ▾]` + menu, trên header public, auth, admin và thanh trên màn soạn bài.
 * - `<app-language-switcher variant="buttons" />`: nhãn "Ngôn ngữ" + `.btn-group` trong offcanvas mobile.
 *
 * Đổi slug ở chi tiết bài và trang danh mục do chính màn đó làm khi `language.current` đổi
 * (docs/phase-4-frontend.md mục 3.4).
 *
 * Ẩn/hiện theo màn đặt class lên thẻ host: `<app-language-switcher class="d-none d-md-block" />`.
 */
@Component({
  selector: 'app-language-switcher',
  imports: [
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    NgbDropdownButtonItem,
    TranslatePipe,
    UpperCasePipe,
  ],
  template: `
    @if (variant() === 'buttons') {
      <div class="public-offcanvas__label" [id]="labelId">
        {{ 'common.language' | translate }}
      </div>
      <div
        class="btn-group w-100"
        role="group"
        [attr.aria-labelledby]="labelId"
      >
        @for (lang of language.languages(); track lang.code) {
          @let active = lang.code === language.current();
          <button
            type="button"
            class="btn btn-sm"
            [class.btn-primary]="active"
            [class.btn-outline-secondary]="!active"
            [attr.aria-pressed]="active"
            (click)="select(lang.code)"
          >
            {{ lang.name }}
          </button>
        }
      </div>
    } @else {
      <div class="dropdown" ngbDropdown placement="bottom-end">
        <button
          type="button"
          class="icon-btn icon-btn--text"
          ngbDropdownToggle
          [attr.aria-label]="'common.language' | translate"
        >
          {{ language.current() | uppercase }}
          <i class="bi bi-chevron-down small" aria-hidden="true"></i>
        </button>
        <ul class="dropdown-menu dropdown-menu-end" ngbDropdownMenu>
          @for (lang of language.languages(); track lang.code) {
            @let active = lang.code === language.current();
            <li>
              <button
                type="button"
                ngbDropdownItem
                [class.active]="active"
                [attr.aria-current]="active ? 'true' : null"
                (click)="select(lang.code)"
              >
                {{ lang.name }}
                @if (active) {
                  <i class="bi bi-check2 ms-auto" aria-hidden="true"></i>
                }
              </button>
            </li>
          }
        </ul>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitcherComponent {
  readonly variant = input<'dropdown' | 'buttons'>('dropdown');
  protected readonly language = inject(LanguageService);
  protected readonly labelId = `languageLabel${nextId++}`;

  /** Bấm lại ngôn ngữ đang chọn thì không làm gì. */
  protected select(code: string): void {
    if (code === this.language.current()) return;
    void this.language.use(code);
  }
}
