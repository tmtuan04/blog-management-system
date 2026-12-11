import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  viewChild,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { RichTextEditorComponent } from '../../../shared/components/rich-text-editor/rich-text-editor.component';
import { FieldErrorComponent, InvalidDirective } from '../../../shared/forms';
import { POST_STATUSES } from '../posts/admin-posts.models';
import {
  EXCERPT_MAX,
  POST_FORM_MESSAGES,
  TranslationForm,
} from './post-form.form';

/** Vai trò của form: chữ ở đầu form ("Bản gốc · Tiếng Việt") */
export type TranslationRole = 'original' | 'translation' | 'new';

const ROLE_KEYS: Record<TranslationRole, string> = {
  original: 'admin.post_form.original',
  translation: 'admin.post_form.translation',
  new: 'admin.post_form.new_translation',
};

/**
 * Form một bản dịch (`post-translation-form` của `html/admin/post-create.html`, `post-edit.html`):
 * dòng "Bản gốc · Tiếng Việt" + ô trạng thái, ghi chú "bản dịch không bắt buộc" (tùy chọn), tiêu đề, tóm tắt,
 * nội dung (`rich-text-editor`). Dùng trong tab ngôn ngữ của màn tạo bài và màn sửa bài.
 *
 * Nhóm ô (`translationGroup()` của post-form.form.ts) do màn giữ, truyền vào `group`. Id các ô theo `code`
 * để nhiều tab cùng có mặt trên trang không trùng id.
 */
@Component({
  selector: 'app-post-translation-form',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    RichTextEditorComponent,
    FieldErrorComponent,
    InvalidDirective,
  ],
  template: `
    <div [formGroup]="group()">
      <div class="post-form__head">
        <p class="text-meta mb-0">
          {{ roleKey() | translate }} · {{ languageName() }}
        </p>
        <div class="post-form__status">
          <label class="text-meta" [for]="ids().status">{{
            'admin.post_form.status' | translate
          }}</label>
          <select
            class="form-select form-select-sm"
            [id]="ids().status"
            formControlName="status"
          >
            @for (status of statuses; track status) {
              <option [value]="status">
                {{ 'post.status.' + status | translate }}
              </option>
            }
          </select>
        </div>
      </div>

      @if (optionalHint()) {
        <div class="alert-inline alert-inline--success mb-4" role="note">
          <i class="bi bi-info-circle" aria-hidden="true"></i>
          <div>
            {{ 'admin.post_form.translation_optional_hint' | translate }}
          </div>
        </div>
      }

      <label class="visually-hidden" [for]="ids().title">{{
        'admin.post_form.title' | translate
      }}</label>
      <textarea
        class="post-form__title text-post-title"
        [id]="ids().title"
        formControlName="title"
        rows="1"
        [placeholder]="'admin.post_form.title' | translate"
        [attr.aria-describedby]="ids().titleError"
        appInvalid
      ></textarea>
      <app-field-error
        [id]="ids().titleError"
        [control]="group().controls.title"
        [messages]="messages.title"
      />

      <label class="visually-hidden" [for]="ids().excerpt">{{
        'admin.post_form.excerpt' | translate
      }}</label>
      <textarea
        class="post-form__excerpt"
        [id]="ids().excerpt"
        formControlName="excerpt"
        rows="2"
        [maxLength]="excerptMax"
        [placeholder]="'admin.post_form.excerpt_placeholder' | translate"
        [attr.aria-describedby]="ids().excerptError"
        appInvalid
      ></textarea>
      <app-field-error
        [id]="ids().excerptError"
        [control]="group().controls.excerpt"
      />

      <div class="post-form__body">
        <app-rich-text-editor
          formControlName="content"
          [describedBy]="ids().contentError"
        />
        <app-field-error
          [id]="ids().contentError"
          [control]="group().controls.content"
          [messages]="messages.content"
        />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostTranslationFormComponent {
  readonly group = input.required<TranslationForm>();
  /** Mã ngôn ngữ của bản dịch, dùng làm hậu tố id */
  readonly code = input.required<string>();
  /** Tên ngôn ngữ (từ CSDL) ở dòng đầu form */
  readonly languageName = input.required<string>();
  readonly role = input<TranslationRole>('translation');
  /** Ghi chú "Bản dịch không bắt buộc..." (tab bản dịch ở màn tạo bài) */
  readonly optionalHint = input(false);

  protected readonly statuses = POST_STATUSES;
  protected readonly messages = POST_FORM_MESSAGES;
  protected readonly excerptMax = EXCERPT_MAX;
  protected readonly roleKey = computed(() => ROLE_KEYS[this.role()]);
  protected readonly ids = computed(() => {
    const code = this.code();
    return {
      status: `postStatus-${code}`,
      title: `postTitle-${code}`,
      titleError: `postTitleError-${code}`,
      excerpt: `postExcerpt-${code}`,
      excerptError: `postExcerptError-${code}`,
      contentError: `postContentError-${code}`,
    };
  });

  private readonly editor = viewChild(RichTextEditorComponent);
  /** Editor của form này còn ảnh đang tải lên */
  readonly uploading = computed(() => this.editor()?.uploading() ?? false);
}
