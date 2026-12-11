import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
} from '../../forms';
import { ALLOWED_HREF } from './rich-text-editor.extensions';

/** Kết quả của hộp nhập link: link mới, hoặc gỡ link đang có. Bấm Hủy / Esc thì `dismiss` */
export type EditorLinkResult = { href: string } | 'remove';

/** Gõ `angular.dev` (không có giao thức) thì hiểu là `https://angular.dev` */
export function normalizeHref(value: string): string {
  const href = value.trim();
  if (!href || /^[a-z][a-z\d+.-]*:/i.test(href)) return href;
  return `https://${href}`;
}

/** Link `http(s)://...` hoặc `mailto:...`, không có khoảng trắng (docs/phase-4-frontend.md mục 3.8) */
export function linkHref(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value : '';
  if (!value.trim()) return null;
  const href = normalizeHref(value);
  const valid =
    ALLOWED_HREF.test(href) &&
    !/\s/.test(href) &&
    /^(https?:\/\/[^/?#]+|mailto:.+)/i.test(href);
  return valid ? null : { linkHref: true };
}

/**
 * Hộp nhập link của rich text editor (phase 2 không có; chốt dùng modal nhỏ cùng kiểu modal của B2).
 * Đóng với `EditorLinkResult`.
 */
@Component({
  selector: 'app-editor-link-dialog',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
  ],
  template: `
    <form #formEl [formGroup]="form" novalidate (ngSubmit)="submit(formEl)">
      <div class="modal-header border-0 pb-0">
        <h2 class="modal-title fs-5" id="editorLinkTitle">
          {{ 'admin.editor.link' | translate }}
        </h2>
        <button
          type="button"
          class="btn-close"
          [attr.aria-label]="'common.close' | translate"
          (click)="modal.dismiss()"
        ></button>
      </div>
      <div class="modal-body">
        <label class="form-label fw-medium" for="editorLinkHref">{{
          'admin.editor.link_url' | translate
        }}</label>
        <input
          type="text"
          inputmode="url"
          class="form-control"
          id="editorLinkHref"
          formControlName="href"
          placeholder="https://"
          autocomplete="off"
          appInvalid
          aria-describedby="editorLinkHrefError editorLinkHrefHint"
        />
        <app-field-error
          id="editorLinkHrefError"
          [control]="form.controls.href"
          [messages]="{ linkHref: 'validation.link_href' }"
        />
        <div class="form-text" id="editorLinkHrefHint">
          {{ 'admin.editor.link_hint' | translate }}
        </div>
      </div>
      <div class="modal-footer border-0 pt-0">
        @if (editing()) {
          <button
            type="button"
            class="btn btn-outline-danger me-auto"
            (click)="modal.close('remove')"
          >
            {{ 'admin.editor.link_remove' | translate }}
          </button>
        }
        <button
          type="button"
          class="btn btn-outline-secondary"
          (click)="modal.dismiss()"
        >
          {{ 'common.cancel' | translate }}
        </button>
        <button type="submit" class="btn btn-primary">
          {{ 'common.save' | translate }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditorLinkDialogComponent {
  protected readonly modal = inject(NgbActiveModal);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    href: ['', [AppValidators.required, linkHref]],
  });
  /** Đang sửa link có sẵn: hiện nút "Gỡ link" */
  protected readonly editing = signal(false);

  /** Gọi ngay sau khi mở: link đang có ở vị trí con trỏ, rỗng nếu chưa có */
  open(href: string): void {
    this.editing.set(!!href);
    this.form.setValue({ href });
  }

  protected submit(formElement: HTMLFormElement): void {
    if (!revealErrors(this.form, formElement)) return;
    const result: EditorLinkResult = {
      href: normalizeHref(this.form.controls.href.value),
    };
    this.modal.close(result);
  }
}
