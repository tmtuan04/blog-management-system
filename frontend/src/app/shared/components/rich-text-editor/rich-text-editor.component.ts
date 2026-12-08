import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/** Các nút trên thanh công cụ, đúng thứ tự và cách chia nhóm của phase 2 */
export type EditorTool =
  | 'heading2'
  | 'heading3'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'bulletList'
  | 'orderedList'
  | 'blockquote'
  | 'link'
  | 'image';

interface ToolButton {
  readonly tool: EditorTool;
  /** Class Bootstrap Icons */
  readonly icon: string;
  /** Key dịch của `aria-label` */
  readonly label: string;
  /** Nút bật/tắt định dạng chữ: có `aria-pressed` như phase 2 */
  readonly pressable?: boolean;
}

/** Mỗi nhóm cách nhau bởi một `.editor__sep` */
const TOOL_GROUPS: readonly (readonly ToolButton[])[] = [
  [
    { tool: 'heading2', icon: 'bi-type-h2', label: 'admin.editor.heading_2' },
    { tool: 'heading3', icon: 'bi-type-h3', label: 'admin.editor.heading_3' },
  ],
  [
    {
      tool: 'bold',
      icon: 'bi-type-bold',
      label: 'admin.editor.bold',
      pressable: true,
    },
    {
      tool: 'italic',
      icon: 'bi-type-italic',
      label: 'admin.editor.italic',
      pressable: true,
    },
    {
      tool: 'underline',
      icon: 'bi-type-underline',
      label: 'admin.editor.underline',
      pressable: true,
    },
  ],
  [
    {
      tool: 'bulletList',
      icon: 'bi-list-ul',
      label: 'admin.editor.bullet_list',
    },
    {
      tool: 'orderedList',
      icon: 'bi-list-ol',
      label: 'admin.editor.ordered_list',
    },
    { tool: 'blockquote', icon: 'bi-quote', label: 'admin.editor.quote' },
  ],
  [
    { tool: 'link', icon: 'bi-link-45deg', label: 'admin.editor.link' },
    { tool: 'image', icon: 'bi-image', label: 'admin.editor.image' },
  ],
];

let nextId = 0;

/**
 * Rich text editor (`.editor` của phase 2), dùng ở form bài viết (UC13) và form sửa trang tĩnh (UC18).
 * docs/phase-4-frontend.md mục 3.8.
 *
 * Thẻ host mang luôn class `editor`, nên `appInvalid` gắn lên thẻ là có `.editor.is-invalid` đúng như SCSS
 * phase 2; `field-error` đặt ngay sau thẻ.
 *
 * @example
 * <app-rich-text-editor formControlName="content" appInvalid placeholder="admin.editor.placeholder" />
 * <app-field-error controlName="content" />
 */
@Component({
  selector: 'app-rich-text-editor',
  imports: [TranslatePipe],
  host: { class: 'editor d-block' },
  template: `
    <div
      class="editor__toolbar"
      role="toolbar"
      [attr.aria-label]="'admin.editor.toolbar' | translate"
      [attr.aria-controls]="contentId"
    >
      @for (group of toolGroups; track $index; let last = $last) {
        @for (button of group; track button.tool) {
          <button
            type="button"
            class="editor__tool"
            [attr.aria-pressed]="button.pressable ? false : null"
            [attr.aria-label]="button.label | translate"
          >
            <i class="bi" [class]="button.icon" aria-hidden="true"></i>
          </button>
        }
        @if (!last) {
          <span class="editor__sep" aria-hidden="true"></span>
        }
      }
    </div>

    <!-- Tiptap gắn vùng soạn (.editor__content.prose, id = contentId) vào đây -->
    <div #mount></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RichTextEditorComponent {
  /** Key dịch của placeholder: bài viết `admin.editor.placeholder`, trang tĩnh `admin.page_edit.content_placeholder` */
  readonly placeholder = input('admin.editor.placeholder');
  /** Key dịch của `aria-label` vùng soạn */
  readonly label = input('admin.editor.content');

  protected readonly toolGroups = TOOL_GROUPS;
  /** Id riêng cho vùng soạn: một trang có nhiều editor (mỗi tab ngôn ngữ một cái) */
  readonly contentId = `rte-content-${++nextId}`;
}
