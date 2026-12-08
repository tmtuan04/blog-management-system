import { formatNumber } from '@angular/common';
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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  ControlValueAccessor,
  NgControl,
} from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ChainedCommands, Editor } from '@tiptap/core';
import { finalize } from 'rxjs';
import { isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { LanguageService } from '../../../core/i18n/language.service';
import {
  IMAGE_ACCEPT,
  ImageFileError,
  UploadService,
  checkImageFile,
} from '../../../core/upload/upload.service';
import { controlVersion, showsError } from '../../forms';
import { UploadUrlPipe } from '../../pipes/upload-url.pipe';
import {
  EditorLinkDialogComponent,
  EditorLinkResult,
} from './editor-link-dialog.component';
import { editorExtensions, editorHtml } from './rich-text-editor.extensions';
import {
  addUploadPlaceholder,
  createUploadPlaceholderDom,
  findUploadPlaceholder,
  removeUploadPlaceholder,
} from './upload-placeholder';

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

/** Câu lỗi upload ảnh dưới editor */
interface UploadError {
  readonly key: string;
  readonly params?: Record<string, unknown>;
}

let nextId = 0;

/**
 * Rich text editor (`.editor` của phase 2), dùng ở form bài viết (UC13) và form sửa trang tĩnh (UC18).
 * docs/phase-4-frontend.md mục 3.8.
 *
 * Là form control: giá trị là chuỗi HTML, `''` khi không có nội dung để `Validators.required` bắt được.
 * Tự gắn `.is-invalid` lên thẻ host (`.editor.is-invalid` của SCSS) và `aria-invalid` lên vùng soạn khi ô
 * đã chạm mà sai, không cần `appInvalid`. `field-error` đặt ngay sau thẻ, id của nó truyền vào `describedBy`.
 * `revealErrors` đặt focus vào thẻ host thì focus chuyển vào vùng soạn.
 *
 * Nút ảnh: chọn file, kiểm tra đuôi và dung lượng, `POST /uploads/images`, chèn `<img src="/uploads/images/...">`
 * đúng chỗ con trỏ lúc bấm. `uploading()` cho màn biết còn ảnh đang tải (để khóa nút Lưu nếu cần).
 *
 * @example
 * <app-rich-text-editor formControlName="content" placeholder="admin.editor.placeholder" describedBy="contentError" />
 * <app-field-error id="contentError" [control]="form.controls.content" [messages]="{ required: 'validation.content_required' }" />
 */
@Component({
  selector: 'app-rich-text-editor',
  imports: [TranslatePipe],
  host: {
    class: 'editor d-block',
    tabindex: '-1',
    '[class.is-invalid]': 'invalid()',
    '(focus)': 'focus()',
  },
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

    <!-- Nút ảnh mở hộp chọn file này; ẩn hẳn, không vào thứ tự Tab -->
    <input
      #fileInput
      type="file"
      class="visually-hidden"
      tabindex="-1"
      aria-hidden="true"
      [accept]="imageAccept"
      (change)="onFileSelected(fileInput)"
    />
    @if (uploadError(); as error) {
      <div class="invalid-feedback d-block" role="alert">
        {{ error.key | translate: error.params }}
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RichTextEditorComponent implements ControlValueAccessor {
  /** Key dịch của placeholder: bài viết `admin.editor.placeholder`, trang tĩnh `admin.page_edit.content_placeholder` */
  readonly placeholder = input('admin.editor.placeholder');
  /** Key dịch của `aria-label` vùng soạn */
  readonly label = input('admin.editor.content');
  /** Id của `field-error` (và câu gợi ý nếu có), gắn vào `aria-describedby` của vùng soạn */
  readonly describedBy = input<string>();

  protected readonly toolGroups = TOOL_GROUPS;
  protected readonly imageAccept = IMAGE_ACCEPT;
  /** Id riêng cho vùng soạn: một trang có nhiều editor (mỗi tab ngôn ngữ một cái) */
  readonly contentId = `rte-content-${++nextId}`;

  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly modals = inject(NgbModal);
  private readonly uploads = inject(UploadService);
  private readonly destroyRef = inject(DestroyRef);
  /** formControlName / formControl trên chính thẻ này: component tự làm value accessor của nó */
  private readonly ngControl = inject(NgControl, {
    self: true,
    optional: true,
  });
  private readonly mount = viewChild.required<ElementRef<HTMLElement>>('mount');
  private readonly fileInput =
    viewChild.required<ElementRef<HTMLInputElement>>('fileInput');
  /** Tạo sau lần render đầu tiên, khi đã có thẻ để gắn vào */
  protected editor: Editor | null = null;

  /** Cập nhật sau mỗi thay đổi của editor (gõ, di chuyển con trỏ, bấm nút) */
  protected readonly toolbar = signal<ToolbarState>(TOOLBAR_DISABLED);

  // ControlValueAccessor
  /** Giá trị form ghi vào trước khi Tiptap được tạo */
  private value = '';
  private readonly disabled = signal(false);
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  /** formControlName chỉ có control sau ngOnChanges của nó: gán khi tạo Tiptap */
  private readonly control = signal<AbstractControl | null>(null);
  private readonly controlChanged = controlVersion(() => this.control());
  protected readonly invalid = computed(() => {
    this.controlChanged();
    const control = this.control();
    return !!control && showsError(control);
  });

  // Upload ảnh
  private readonly pendingUploads = signal(0);
  /** Còn ảnh đang tải lên: lưu lúc này thì bài thiếu ảnh đó */
  readonly uploading = computed(() => this.pendingUploads() > 0);
  protected readonly uploadError = signal<UploadError | null>(null);
  private nextUploadId = 0;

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
    if (this.ngControl) this.ngControl.valueAccessor = this;

    afterNextRender(() => {
      const editor = new Editor({
        element: this.mount().nativeElement,
        content: this.value,
        editable: !this.disabled(),
        extensions: editorExtensions({
          placeholder: () => this.texts().placeholder,
        }),
        editorProps: {
          // Hàm, không phải object: ProseMirror gọi lại mỗi lần vẽ nên nhãn đổi theo ngôn ngữ
          attributes: () => {
            const { label, placeholder } = this.texts();
            const describedBy = this.describedBy();
            return {
              id: this.contentId,
              class: 'editor__content prose',
              role: 'textbox',
              'aria-multiline': 'true',
              'aria-label': label,
              'aria-placeholder': placeholder,
              ...(describedBy ? { 'aria-describedby': describedBy } : {}),
              ...(this.invalid() ? { 'aria-invalid': 'true' } : {}),
            };
          },
        },
      });
      editor.on('transaction', () => this.toolbar.set(toolbarState(editor)));
      editor.on('update', () => {
        this.value = editorHtml(editor);
        this.onChange(this.value);
      });
      editor.on('blur', () => this.onTouched());
      this.toolbar.set(toolbarState(editor));
      this.editor = editor;
      this.control.set(this.ngControl?.control ?? null);
    });

    // Tiptap không biết signal đổi: vẽ lại để đọc nhãn, placeholder, trạng thái lỗi mới
    effect(() => {
      this.texts();
      this.describedBy();
      this.invalid();
      untracked(() => this.redraw());
    });

    this.destroyRef.onDestroy(() => this.editor?.destroy());
  }

  /** Đặt focus vào vùng soạn */
  focus(): void {
    const editor = this.editor;
    if (editor && !editor.isDestroyed) editor.commands.focus();
  }

  writeValue(value: string | null | undefined): void {
    this.value = value ?? '';
    const editor = this.editor;
    // Giá trị chính editor vừa phát ra thì không nạp lại, để con trỏ không nhảy
    if (editor && !editor.isDestroyed && this.value !== editorHtml(editor)) {
      editor.commands.setContent(this.value, { emitUpdate: false });
    }
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
    const editor = this.editor;
    if (editor && !editor.isDestroyed) {
      editor.setEditable(!disabled, false);
      this.toolbar.set(toolbarState(editor));
    }
  }

  protected run(tool: EditorTool): void {
    const editor = this.editor;
    if (!editor || editor.isDestroyed) return;
    if (tool === 'link') {
      void this.editLink(editor);
    } else if (tool === 'image') {
      this.fileInput().nativeElement.click();
    } else {
      FORMATS[tool].toggle(editor.chain().focus()).run();
    }
  }

  protected onFileSelected(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // Xóa để chọn lại đúng file đó (sau khi lỗi) vẫn có sự kiện change
    input.value = '';
    const editor = this.editor;
    if (!file || !editor || editor.isDestroyed) return;
    this.uploadError.set(null);
    const problem = checkImageFile(file);
    if (problem) {
      this.uploadError.set(this.fileError(problem, file));
      return;
    }
    this.upload(editor, file);
  }

  private upload(editor: Editor, file: File): void {
    const id = ++this.nextUploadId;
    const placeholder = createUploadPlaceholderDom(
      this.mount().nativeElement.ownerDocument,
      {
        uploading: this.translate.instant('admin.editor.uploading') as string,
        progress: this.translate.instant(
          'admin.editor.upload_progress',
        ) as string,
      },
    );
    addUploadPlaceholder(editor, id, placeholder.dom);
    this.pendingUploads.update((count) => count + 1);
    this.uploads
      .uploadImage(file)
      .pipe(
        finalize(() => {
          removeUploadPlaceholder(editor, id);
          this.pendingUploads.update((count) => count - 1);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (event) => {
          if (event.type === 'progress') placeholder.setPercent(event.percent);
          else this.insertImage(editor, id, event.image.path);
        },
        error: (err: unknown) =>
          this.uploadError.set(this.uploadFailure(err, file)),
      });
  }

  /** Chèn ảnh vào chỗ khối chờ (đã dời theo nội dung gõ thêm trong lúc chờ), không lấy focus */
  private insertImage(editor: Editor, id: number, path: string): void {
    if (editor.isDestroyed) return;
    const pos =
      findUploadPlaceholder(editor.state, id) ?? editor.state.selection.from;
    editor
      .chain()
      .insertContentAt(pos, {
        type: 'image',
        attrs: { src: toUploadUrl(path) },
      })
      .run();
  }

  private fileError(problem: ImageFileError, file: File): UploadError {
    if (problem === 'type') {
      return { key: 'validation.image_type', params: { file: file.name } };
    }
    const locale = this.language.uiLang();
    const size = `${formatNumber(file.size / 1024 / 1024, locale, '1.0-1')}MB`;
    return {
      key: 'validation.image_too_large',
      params: { file: file.name, size },
    };
  }

  private uploadFailure(err: unknown, file: File): UploadError {
    // Lỗi mạng, 5xx (không có toast vì skipErrorToast), lỗi lạ
    if (!isApiError(err) || err.status === 0 || err.status >= 500) {
      return { key: 'admin.editor.upload_failed' };
    }
    // Đuôi đúng nhưng nội dung không phải ảnh đó (backend đọc MIME thật): backend chỉ có message tiếng Việt (Q5)
    if (err.code === 'VALIDATION_ERROR') {
      return { key: 'validation.image_type', params: { file: file.name } };
    }
    return { key: errorKey(err.code) };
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

const uploadUrl = new UploadUrlPipe();

/** `uploads/images/<uuid>.webp` → `/uploads/images/<uuid>.webp`, cùng quy tắc với pipe `uploadUrl` */
function toUploadUrl(path: string): string {
  return uploadUrl.transform(path) ?? path;
}
