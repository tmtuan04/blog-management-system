import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ChainedCommands, Editor } from '@tiptap/core';
import {
  EditorLinkDialogComponent,
  EditorLinkResult,
} from './editor-link-dialog.component';
import { editorExtensions } from './rich-text-editor.extensions';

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

/** Nút bật/tắt một định dạng (mọi nút trừ link, ảnh) */
type FormatTool = Exclude<EditorTool, 'link' | 'image'>;

interface Format {
  /** Tên node / mark của Tiptap, dùng cho `isActive` */
  readonly name: string;
  readonly attrs?: Record<string, unknown>;
  readonly toggle: (chain: ChainedCommands) => ChainedCommands;
}

const FORMATS: Readonly<Record<FormatTool, Format>> = {
  heading2: {
    name: 'heading',
    attrs: { level: 2 },
    toggle: (c) => c.toggleHeading({ level: 2 }),
  },
  heading3: {
    name: 'heading',
    attrs: { level: 3 },
    toggle: (c) => c.toggleHeading({ level: 3 }),
  },
  bold: { name: 'bold', toggle: (c) => c.toggleBold() },
  italic: { name: 'italic', toggle: (c) => c.toggleItalic() },
  underline: { name: 'underline', toggle: (c) => c.toggleUnderline() },
  bulletList: { name: 'bulletList', toggle: (c) => c.toggleBulletList() },
  orderedList: { name: 'orderedList', toggle: (c) => c.toggleOrderedList() },
  blockquote: { name: 'blockquote', toggle: (c) => c.toggleBlockquote() },
};

export interface ToolState {
  /** Định dạng đang bật ở vị trí con trỏ: `.is-active`, `aria-pressed` */
  readonly active: boolean;
  /** Bấm được: tắt khi editor chưa sẵn sàng, bị khóa, hoặc định dạng không áp được (ví dụ đậm trong khối mã) */
  readonly enabled: boolean;
}

export type ToolbarState = Readonly<Record<EditorTool, ToolState>>;

const ALL_TOOLS = TOOL_GROUPS.flat().map((button) => button.tool);

const TOOLBAR_DISABLED = Object.fromEntries(
  ALL_TOOLS.map((tool) => [tool, { active: false, enabled: false }]),
) as ToolbarState;

/** Trạng thái các nút theo vị trí con trỏ hiện tại */
export function toolbarState(editor: Editor): ToolbarState {
  const editable = editor.isEditable;
  const state = { ...TOOLBAR_DISABLED } as Record<EditorTool, ToolState>;
  for (const [tool, format] of Object.entries(FORMATS) as [
    FormatTool,
    Format,
  ][]) {
    state[tool] = {
      active: editor.isActive(format.name, format.attrs),
      enabled: editable && format.toggle(editor.can().chain()).run(),
    };
  }
  state.link = { active: editor.isActive('link'), enabled: editable };
  state.image = { active: false, enabled: editable };
  return state;
}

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
 * <app-field-error [control]="form.controls.content" [messages]="{ required: 'validation.content_required' }" />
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
          @let state = toolbar()[button.tool];
          <!-- mousedown preventDefault: bấm nút bằng chuột không làm vùng soạn mất focus và vùng chọn -->
          <button
            type="button"
            class="editor__tool"
            [class.is-active]="state.active"
            [attr.aria-pressed]="button.pressable ? state.active : null"
            [attr.aria-label]="button.label | translate"
            [disabled]="!state.enabled"
            (mousedown)="$event.preventDefault()"
            (click)="run(button.tool)"
          >
            <i class="bi" [class]="button.icon" aria-hidden="true"></i>
          </button>
        }
        @if (!last) {
          <span class="editor__sep" aria-hidden="true"></span>
        }
      }
    </div>

    <!-- Tiptap gắn vùng soạn div.editor__content.prose (id = contentId) vào đây -->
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

  private readonly translate = inject(TranslateService);
  private readonly modals = inject(NgbModal);
  private readonly mount = viewChild.required<ElementRef<HTMLElement>>('mount');
  /** Tạo sau lần render đầu tiên, khi đã có thẻ để gắn vào */
  protected editor: Editor | null = null;

  /** Cập nhật sau mỗi thay đổi của editor (gõ, di chuyển con trỏ, bấm nút) */
  protected readonly toolbar = signal<ToolbarState>(TOOLBAR_DISABLED);

  /** Nhãn và placeholder đã dịch, dịch lại khi đổi ngôn ngữ hoặc đổi input */
  private readonly langChange = toSignal(this.translate.onLangChange);
  private readonly texts = computed(() => {
    this.langChange();
    return {
      label: this.translate.instant(this.label()) as string,
      placeholder: this.translate.instant(this.placeholder()) as string,
    };
  });

  constructor() {
    afterNextRender(() => {
      const editor = new Editor({
        element: this.mount().nativeElement,
        extensions: editorExtensions({
          placeholder: () => this.texts().placeholder,
        }),
        editorProps: {
          // Hàm, không phải object: ProseMirror gọi lại mỗi lần vẽ nên nhãn đổi theo ngôn ngữ
          attributes: () => {
            const { label, placeholder } = this.texts();
            return {
              id: this.contentId,
              class: 'editor__content prose',
              role: 'textbox',
              'aria-multiline': 'true',
              'aria-label': label,
              'aria-placeholder': placeholder,
            };
          },
        },
      });
      editor.on('transaction', () => this.toolbar.set(toolbarState(editor)));
      this.toolbar.set(toolbarState(editor));
      this.editor = editor;
    });

    // Tiptap không biết signal đổi: vẽ lại để đọc nhãn, placeholder mới
    effect(() => {
      this.texts();
      untracked(() => this.redraw());
    });

    inject(DestroyRef).onDestroy(() => this.editor?.destroy());
  }

  protected run(tool: EditorTool): void {
    const editor = this.editor;
    if (!editor || editor.isDestroyed) return;
    if (tool === 'link') {
      void this.editLink(editor);
    } else if (tool !== 'image') {
      FORMATS[tool].toggle(editor.chain().focus()).run();
    }
    // Ảnh: bước 5 (chọn file, POST /uploads/images)
  }

  /**
   * Mở hộp nhập link. Có chữ đang chọn thì gắn link vào chữ đó; con trỏ nằm trong link thì sửa cả link;
   * không chọn gì thì chèn chính địa chỉ link làm chữ.
   */
  private async editLink(editor: Editor): Promise<void> {
    const current = editor.getAttributes('link')['href'] as string | undefined;
    const ref = this.modals.open(EditorLinkDialogComponent, {
      centered: true,
      ariaLabelledBy: 'editorLinkTitle',
    });
    (ref.componentInstance as EditorLinkDialogComponent).open(current ?? '');

    let result: EditorLinkResult;
    try {
      result = (await ref.result) as EditorLinkResult;
    } catch {
      // Hủy, Esc, bấm ra ngoài: trả focus về vùng soạn, vùng chọn giữ nguyên
      if (!editor.isDestroyed) editor.commands.focus();
      return;
    }
    if (editor.isDestroyed) return;

    const chain = editor.chain().focus().extendMarkRange('link');
    if (result === 'remove') {
      chain.unsetLink().run();
    } else if (editor.state.selection.empty && !editor.isActive('link')) {
      chain
        .insertContent({
          type: 'text',
          text: result.href,
          marks: [{ type: 'link', attrs: { href: result.href } }],
        })
        // Chữ gõ tiếp sau link không thuộc link
        .unsetMark('link')
        .run();
    } else {
      chain.setLink({ href: result.href }).run();
    }
  }

  private redraw(): void {
    const editor = this.editor;
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr);
  }
}
