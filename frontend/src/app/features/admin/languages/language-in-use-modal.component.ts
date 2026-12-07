import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { AdminLanguage } from './admin-languages.models';

/**
 * Khối `language-in-use-dialog` của `html/admin/languages.html`: ngôn ngữ còn bản dịch bài viết thì không
 * xóa được (UC16), chỉ gợi ý tắt. Mở bằng `NgbModal`, truyền ngôn ngữ qua `language.set(...)`.
 */
@Component({
  selector: 'app-language-in-use-modal',
  imports: [TranslatePipe],
  template: `
    @let l = language();
    <div class="modal-header border-0 pb-0">
      <h2 class="modal-title fs-5" id="languageInUseTitle">
        {{ 'admin.languages.in_use_title' | translate }}
      </h2>
      <button
        type="button"
        class="btn-close"
        [attr.aria-label]="'common.close' | translate"
        (click)="modal.dismiss()"
      ></button>
    </div>
    <div class="modal-body">
      <p class="fw-semibold mb-2">{{ l?.name }} ({{ l?.code }})</p>
      <p class="text-body-secondary mb-0">
        {{
          'admin.languages.in_use_text'
            | translate: { count: l?.postTranslationCount }
        }}
      </p>
    </div>
    <div class="modal-footer border-0 pt-0">
      <button
        type="button"
        class="btn btn-primary"
        (click)="modal.close()"
      >
        {{ 'common.understood' | translate }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageInUseModalComponent {
  protected readonly modal = inject(NgbActiveModal);
  readonly language = signal<AdminLanguage | null>(null);
}
