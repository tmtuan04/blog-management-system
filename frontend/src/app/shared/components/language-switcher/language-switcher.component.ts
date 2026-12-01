import { UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  NgbDropdown,
  NgbDropdownButtonItem,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../../core/i18n/language.service';

/**
 * Bộ chọn ngôn ngữ `[VI ▾]` trên header public, auth, admin và thanh trên màn soạn bài (UC09).
 *
 * A1 chỉ dựng khung: nút hiện mã ngôn ngữ đang chọn, menu liệt kê ngôn ngữ đang hoạt động.
 * C4 làm hành vi: bấm một mục gọi `language.use(lang.code)`, biến thể nút bấm trong offcanvas mobile,
 * đổi slug ở trang danh mục (docs/phase-4-frontend.md mục 3.4, 8.3).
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitcherComponent {
  protected readonly language = inject(LanguageService);
}
