import { ChangeDetectionStrategy, Component, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { ApiError } from '../../../core/api';
import { LanguageService } from '../../../core/i18n/language.service';
import { registerAppLocales } from '../../../core/i18n/locale';
import {
  IMAGE_MAX_BYTES,
  UploadEvent,
  UploadService,
} from '../../../core/upload/upload.service';
import { AppValidators, FieldErrorComponent } from '../../forms';
import { EditorLinkResult } from './editor-link-dialog.component';
import { RichTextEditorComponent } from './rich-text-editor.component';
import { editorHtml } from './rich-text-editor.extensions';

const uploadImage = vi.fn();

/** Dịch (chưa có file dịch thì hiện key), upload và ngôn ngữ giả; thêm provider riêng của từng nhóm test */
function provideEditorTesting(...extra: Provider[]): Provider[] {
  return [
    provideTranslateService(),
    { provide: UploadService, useValue: { uploadImage } },
    { provide: LanguageService, useValue: { uiLang: () => 'vi' } },
    ...extra,
  ];
}

// jsdom không tính bố cục, Range thiếu các hàm này: ProseMirror gọi chúng khi cuộn tới con trỏ sau focus()
beforeAll(() => {
  const range = Range.prototype as Partial<Range>;
  range.getClientRects ??= () => [] as unknown as DOMRectList;
  range.getBoundingClientRect ??= () =>
    ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
});

describe('RichTextEditorComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideEditorTesting() });
  });

  function render() {
    const fixture = TestBed.createComponent(RichTextEditorComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('thẻ host mang class editor (.editor của phase 2)', () => {
    const host = render().nativeElement as HTMLElement;
    expect(host.classList).toContain('editor');
  });

  it('thanh công cụ giống phase 2: 10 nút, 4 nhóm, 3 nút có aria-pressed', () => {
    const host = render().nativeElement as HTMLElement;
    const toolbar = host.querySelector('.editor__toolbar') as HTMLElement;
    expect(toolbar.getAttribute('role')).toBe('toolbar');
    expect(toolbar.getAttribute('aria-label')).toBe('admin.editor.toolbar');

    const buttons = [...toolbar.querySelectorAll('button.editor__tool')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'admin.editor.heading_2',
      'admin.editor.heading_3',
      'admin.editor.bold',
      'admin.editor.italic',
      'admin.editor.underline',
      'admin.editor.bullet_list',
      'admin.editor.ordered_list',
      'admin.editor.quote',
      'admin.editor.link',
      'admin.editor.image',
    ]);
    expect(buttons.every((b) => b.getAttribute('type') === 'button')).toBe(
      true,
    );
    expect(
      buttons
        .filter((b) => b.hasAttribute('aria-pressed'))
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'admin.editor.bold',
      'admin.editor.italic',
      'admin.editor.underline',
    ]);
    expect(toolbar.querySelectorAll('.editor__sep').length).toBe(3);
  });

  async function renderMounted() {
    const fixture = render();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const content = host.querySelector('.editor__content') as HTMLElement;
    return { fixture, host, content };
  }

  it('gắn vùng soạn Tiptap với class, role, nhãn của phase 2', async () => {
    const { fixture, content } = await renderMounted();
    expect(content).not.toBeNull();
    expect(content.classList).toContain('prose');
    expect(content.getAttribute('contenteditable')).toBe('true');
    expect(content.getAttribute('role')).toBe('textbox');
    expect(content.getAttribute('aria-multiline')).toBe('true');
    expect(content.id).toBe(fixture.componentInstance.contentId);
    expect(content.getAttribute('aria-label')).toBe('admin.editor.content');
    expect(content.getAttribute('aria-placeholder')).toBe(
      'admin.editor.placeholder',
    );
  });

  it('placeholder: đoạn trống mang data-placeholder, đổi theo input', async () => {
    const { fixture, content } = await renderMounted();
    expect(
      content
        .querySelector('p.is-editor-empty')
        ?.getAttribute('data-placeholder'),
    ).toBe('admin.editor.placeholder');

    fixture.componentRef.setInput(
      'placeholder',
      'admin.page_edit.content_placeholder',
    );
    await fixture.whenStable();
    expect(content.getAttribute('aria-placeholder')).toBe(
      'admin.page_edit.content_placeholder',
    );
    expect(
      content
        .querySelector('p.is-editor-empty')
        ?.getAttribute('data-placeholder'),
    ).toBe('admin.page_edit.content_placeholder');
  });

  it('đổi ngôn ngữ thì nhãn và placeholder dịch lại', async () => {
    const { fixture, content } = await renderMounted();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      admin: {
        editor: { content: 'Content', placeholder: 'Tell your story...' },
      },
    });
    translate.use('en');
    await fixture.whenStable();
    expect(content.getAttribute('aria-label')).toBe('Content');
    expect(
      content
        .querySelector('p.is-editor-empty')
        ?.getAttribute('data-placeholder'),
    ).toBe('Tell your story...');
  });

  it('hủy component thì hủy Tiptap', async () => {
    const { fixture } = await renderMounted();
    const editor = fixture.componentInstance['editor'];
    expect(editor?.isDestroyed).toBe(false);
    fixture.destroy();
    expect(editor?.isDestroyed).toBe(true);
  });

  it('mỗi editor một id vùng soạn, thanh công cụ trỏ aria-controls vào đó', () => {
    const first = render();
    const second = render();
    expect(first.componentInstance.contentId).not.toBe(
      second.componentInstance.contentId,
    );
    const toolbar = (first.nativeElement as HTMLElement).querySelector(
      '.editor__toolbar',
    );
    expect(toolbar?.getAttribute('aria-controls')).toBe(
      first.componentInstance.contentId,
    );
  });
});

describe('RichTextEditorComponent: thanh công cụ', () => {
  const openModal = vi.fn();
  const dialogOpen = vi.fn();

  beforeEach(() => {
    openModal.mockReset();
    dialogOpen.mockReset();
    TestBed.configureTestingModule({
      providers: provideEditorTesting({
        provide: NgbModal,
        useValue: { open: openModal },
      }),
    });
  });

  /** Hộp nhập link trả `result` (hoặc bị hủy nếu `result` là `undefined`) */
  function linkDialogReturns(result?: EditorLinkResult): void {
    openModal.mockReturnValue({
      componentInstance: { open: dialogOpen },
      result:
        result === undefined
          ? Promise.reject(new Error('dismiss'))
          : Promise.resolve(result),
    });
  }

  async function setup(html: string) {
    const fixture = TestBed.createComponent(RichTextEditorComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const editor = fixture.componentInstance['editor']!;
    editor.commands.setContent(html);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      host.querySelector<HTMLButtonElement>(
        `button[aria-label="admin.editor.${label}"]`,
      )!;
    const click = async (label: string) => {
      button(label).click();
      await fixture.whenStable();
      // Chờ kết quả của hộp nhập link (Promise)
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    const select = async (from: number, to = from) => {
      editor.commands.setTextSelection({ from, to });
      await fixture.whenStable();
    };
    return { fixture, editor, button, click, select };
  }

  it.each([
    ['heading_2', '<h2>abc</h2>'],
    ['heading_3', '<h3>abc</h3>'],
    ['bold', '<p><strong>abc</strong></p>'],
    ['italic', '<p><em>abc</em></p>'],
    ['underline', '<p><u>abc</u></p>'],
    ['bullet_list', '<ul><li><p>abc</p></li></ul>'],
    ['ordered_list', '<ol><li><p>abc</p></li></ol>'],
    ['quote', '<blockquote><p>abc</p></blockquote>'],
  ])('nút %s sinh %s và sáng lên', async (label, expected) => {
    const { editor, button, click, select } = await setup('<p>abc</p>');
    await select(1, 4);
    expect(button(label).classList).not.toContain('is-active');
    await click(label);
    expect(editorHtml(editor)).toBe(expected);
    expect(button(label).classList).toContain('is-active');
  });

  it('bấm lần nữa thì tắt định dạng; aria-pressed theo trạng thái', async () => {
    const { editor, button, click, select } = await setup('<p>abc</p>');
    await select(1, 4);
    expect(button('bold').getAttribute('aria-pressed')).toBe('false');
    await click('bold');
    expect(button('bold').getAttribute('aria-pressed')).toBe('true');
    await click('bold');
    expect(editorHtml(editor)).toBe('<p>abc</p>');
    expect(button('bold').getAttribute('aria-pressed')).toBe('false');
  });

  it('chỉ đậm, nghiêng, gạch chân có aria-pressed', async () => {
    const { button } = await setup('<h2>abc</h2>');
    expect(button('heading_2').classList).toContain('is-active');
    expect(button('heading_2').hasAttribute('aria-pressed')).toBe(false);
  });

  it('trạng thái nút đi theo con trỏ', async () => {
    const { button, select } = await setup(
      '<h2>a</h2><p><strong>b</strong></p>',
    );
    await select(2);
    expect(button('heading_2').classList).toContain('is-active');
    expect(button('bold').classList).not.toContain('is-active');
    await select(5);
    expect(button('heading_2').classList).not.toContain('is-active');
    expect(button('bold').classList).toContain('is-active');
  });

  it('định dạng không áp được thì nút bị khóa (đậm trong khối mã)', async () => {
    const { button, select } = await setup('<pre><code>x</code></pre>');
    await select(1);
    expect(button('bold').disabled).toBe(true);
    expect(button('link').disabled).toBe(false);
  });

  it('nhấn chuột vào nút không lấy focus khỏi vùng soạn', async () => {
    const { button } = await setup('<p>abc</p>');
    const event = new MouseEvent('mousedown', { cancelable: true });
    button('bold').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  describe('link', () => {
    it('không chọn chữ: chèn địa chỉ làm chữ, gõ tiếp không thuộc link', async () => {
      const { editor, click, select } = await setup('<p>Xem </p>');
      await select(5);
      linkDialogReturns({ href: 'https://angular.dev' });
      await click('link');
      expect(dialogOpen).toHaveBeenCalledWith('');
      editor.commands.insertContent(' nhé');
      const html = editorHtml(editor);
      expect(html).toContain('href="https://angular.dev"');
      expect(html).toContain('>https://angular.dev</a> nhé</p>');
    });

    it('có chữ đang chọn: gắn link vào chữ đó', async () => {
      const { editor, button, click, select } = await setup('<p>abc</p>');
      await select(1, 4);
      linkDialogReturns({ href: 'mailto:a@b.vn' });
      await click('link');
      expect(editorHtml(editor)).toContain('href="mailto:a@b.vn"');
      expect(editorHtml(editor)).toContain('>abc</a>');
      expect(button('link').classList).toContain('is-active');
    });

    it('con trỏ trong link: điền sẵn href, sửa cả link', async () => {
      const { editor, click, select } = await setup(
        '<p><a href="https://old.dev">abc</a> x</p>',
      );
      await select(2);
      linkDialogReturns({ href: 'https://new.dev' });
      await click('link');
      expect(dialogOpen).toHaveBeenCalledWith('https://old.dev');
      expect(editorHtml(editor)).toContain('href="https://new.dev"');
      expect(editorHtml(editor)).toContain('>abc</a> x');
    });

    it('Gỡ link: bỏ link cả đoạn, giữ chữ', async () => {
      const { editor, click, select } = await setup(
        '<p><a href="https://old.dev">abc</a> x</p>',
      );
      await select(2);
      linkDialogReturns('remove');
      await click('link');
      expect(editorHtml(editor)).toBe('<p>abc x</p>');
    });

    it('Hủy: nội dung giữ nguyên', async () => {
      const { editor, click, select } = await setup('<p>abc</p>');
      await select(1, 4);
      linkDialogReturns();
      await click('link');
      expect(editorHtml(editor)).toBe('<p>abc</p>');
    });
  });
});

@Component({
  imports: [ReactiveFormsModule, RichTextEditorComponent, FieldErrorComponent],
  template: `
    <form [formGroup]="form">
      <app-rich-text-editor
        formControlName="content"
        describedBy="contentError"
      />
      <app-field-error id="contentError" [control]="form.controls.content" />
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FormHostComponent {
  readonly form = new FormGroup({
    content: new FormControl('<p>Có sẵn</p>', {
      nonNullable: true,
      validators: [AppValidators.required],
    }),
  });
}

describe('RichTextEditorComponent: form control', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideEditorTesting() });
  });

  async function setup() {
    const fixture = TestBed.createComponent(FormHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const editorHost = host.querySelector(
      'app-rich-text-editor',
    ) as HTMLElement;
    const content = host.querySelector('.editor__content') as HTMLElement;
    const control = fixture.componentInstance.form.controls.content;
    const editor = (
      fixture.debugElement.children[0].children[0]
        .componentInstance as RichTextEditorComponent
    )['editor']!;
    return { fixture, editorHost, content, control, editor };
  }

  it('hiện giá trị form có sẵn, không làm control dirty', async () => {
    const { content, control } = await setup();
    expect(content.innerHTML).toContain('Có sẵn');
    expect(control.pristine).toBe(true);
  });

  it('gõ nội dung thì control nhận HTML và dirty', async () => {
    const { editor, control } = await setup();
    editor.commands.setContent('<h2>Tiêu đề</h2>', { emitUpdate: true });
    expect(control.value).toBe('<h2>Tiêu đề</h2>');
    expect(control.dirty).toBe(true);
  });

  it('xóa hết nội dung thì giá trị rỗng, required báo lỗi', async () => {
    const { editor, control } = await setup();
    editor.commands.clearContent(true);
    expect(control.value).toBe('');
    expect(control.hasError('required')).toBe(true);
  });

  it('form ghi giá trị mới thì editor đổi theo, không phát lại valueChanges', async () => {
    const { content, control } = await setup();
    const changes: string[] = [];
    control.valueChanges.subscribe((value) => changes.push(value));
    control.setValue('<p>Mới</p>');
    expect(content.innerHTML).toContain('Mới');
    expect(changes).toEqual(['<p>Mới</p>']);
  });

  it('khóa control thì không sửa được và khóa thanh công cụ', async () => {
    const { fixture, content, editorHost, control } = await setup();
    control.disable();
    await fixture.whenStable();
    expect(content.getAttribute('contenteditable')).toBe('false');
    const buttons = [...editorHost.querySelectorAll('button')];
    expect(buttons.every((b) => b.disabled)).toBe(true);
    control.enable();
    await fixture.whenStable();
    expect(content.getAttribute('contenteditable')).toBe('true');
    expect(editorHost.querySelector('button')!.disabled).toBe(false);
  });

  it('rời vùng soạn thì control touched', async () => {
    const { content, control } = await setup();
    content.dispatchEvent(new FocusEvent('focus'));
    content.dispatchEvent(new FocusEvent('blur'));
    expect(control.touched).toBe(true);
  });

  it('sai và đã chạm: .is-invalid trên thẻ host, aria-invalid trên vùng soạn, câu lỗi bên dưới', async () => {
    const { fixture, editorHost, content, control } = await setup();
    expect(content.getAttribute('aria-describedby')).toBe('contentError');
    control.setValue('');
    await fixture.whenStable();
    expect(editorHost.classList).not.toContain('is-invalid');

    control.markAsTouched();
    await fixture.whenStable();
    expect(editorHost.classList).toContain('is-invalid');
    expect(content.getAttribute('aria-invalid')).toBe('true');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('#contentError')
        ?.textContent,
    ).toContain('validation.required');

    control.setValue('<p>Đã nhập</p>');
    await fixture.whenStable();
    expect(editorHost.classList).not.toContain('is-invalid');
    expect(content.hasAttribute('aria-invalid')).toBe(false);
  });

  it('thẻ host nhận focus được (tabindex -1) để revealErrors đặt focus vào', async () => {
    const { editorHost } = await setup();
    expect(editorHost.getAttribute('tabindex')).toBe('-1');
  });
});

describe('RichTextEditorComponent: upload ảnh', () => {
  beforeAll(() => registerAppLocales());

  beforeEach(() => {
    uploadImage.mockReset();
    TestBed.configureTestingModule({ providers: provideEditorTesting() });
  });

  async function setup(html = '<p>ab</p>') {
    const fixture = TestBed.createComponent(RichTextEditorComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    const editor = component['editor']!;
    editor.commands.setContent(html);
    const host = fixture.nativeElement as HTMLElement;
    const fileInput = host.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    /** Chọn file như người dùng chọn trong hộp chọn file */
    const choose = async (file: File) => {
      Object.defineProperty(fileInput, 'files', {
        value: [file],
        configurable: true,
      });
      fileInput.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const errorText = () =>
      host.querySelector('[role="alert"]')?.textContent?.trim() ?? null;
    const placeholder = () =>
      host.querySelector<HTMLElement>('.editor__content .editor__upload');
    return {
      fixture,
      component,
      editor,
      host,
      fileInput,
      choose,
      errorText,
      placeholder,
    };
  }

  /** upload trả về Subject để test điều khiển tiến độ và kết quả */
  function uploadReturnsSubject(): Subject<UploadEvent> {
    const subject = new Subject<UploadEvent>();
    uploadImage.mockReturnValue(subject);
    return subject;
  }

  const png = (name = 'a.png', size = 10) =>
    new File([new Uint8Array(size)], name, { type: 'image/png' });

  const apiError = (status: number, code: string): ApiError =>
    ({ status, code, message: code, errors: [] }) as unknown as ApiError;

  it('nút ảnh mở hộp chọn file, chỉ nhận jpg, png, webp', async () => {
    const { host, fileInput } = await setup();
    const click = vi.spyOn(fileInput, 'click');
    host
      .querySelector<HTMLButtonElement>(
        'button[aria-label="admin.editor.image"]',
      )!
      .click();
    expect(click).toHaveBeenCalled();
    expect(fileInput.accept).toContain('.webp');
    expect(fileInput.tabIndex).toBe(-1);
  });

  it('sai định dạng: hiện lỗi dưới editor, không gửi', async () => {
    const { choose, errorText } = await setup();
    await choose(png('anh.gif'));
    expect(uploadImage).not.toHaveBeenCalled();
    expect(errorText()).toBe('validation.image_type');
  });

  it('quá 2MB: lỗi có tên file và dung lượng theo định dạng số của ngôn ngữ', async () => {
    const { choose, errorText } = await setup();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('vi', {
      validation: { image_too_large: '{{file}} nặng {{size}}' },
    });
    translate.use('vi');
    await choose(png('lon.png', IMAGE_MAX_BYTES * 1.25));
    expect(uploadImage).not.toHaveBeenCalled();
    expect(errorText()).toBe('lon.png nặng 2,5MB');
  });

  it('đang tải: khối .editor__upload trong vùng soạn, cập nhật phần trăm; xong thì chèn ảnh', async () => {
    const { fixture, component, editor, choose, placeholder } = await setup();
    editor.commands.setTextSelection(2);
    const upload = uploadReturnsSubject();
    const file = png();
    await choose(file);

    expect(uploadImage).toHaveBeenCalledWith(file);
    expect(component.uploading()).toBe(true);
    expect(placeholder()?.getAttribute('contenteditable')).toBe('false');
    expect(placeholder()?.textContent).toContain('admin.editor.uploading 0%');

    upload.next({ type: 'progress', percent: 40 });
    expect(placeholder()?.textContent).toContain('40%');
    expect(
      placeholder()
        ?.querySelector('[role="progressbar"]')
        ?.getAttribute('aria-valuenow'),
    ).toBe('40');
    // Khối chờ là decoration, không vào giá trị form
    expect(editorHtml(editor)).toBe('<p>ab</p>');

    upload.next({
      type: 'done',
      image: {
        path: 'uploads/images/x.webp',
        url: 'http://h/uploads/images/x.webp',
      },
    });
    upload.complete();
    await fixture.whenStable();
    expect(placeholder()).toBeNull();
    expect(component.uploading()).toBe(false);
    expect(editorHtml(editor)).toBe(
      '<p>a</p><img src="/uploads/images/x.webp"><p>b</p>',
    );
  });

  it('gõ thêm phía trước trong lúc chờ: ảnh vẫn vào đúng chỗ đã chọn', async () => {
    const { editor, choose } = await setup();
    editor.commands.setTextSelection(2);
    const upload = uploadReturnsSubject();
    await choose(png());
    editor.commands.insertContentAt(1, 'XY');
    upload.next({
      type: 'done',
      image: { path: 'uploads/images/x.webp', url: '' },
    });
    upload.complete();
    expect(editorHtml(editor)).toBe(
      '<p>XYa</p><img src="/uploads/images/x.webp"><p>b</p>',
    );
  });

  it.each([
    [apiError(0, 'NETWORK_ERROR'), 'admin.editor.upload_failed'],
    [apiError(500, 'INTERNAL_ERROR'), 'admin.editor.upload_failed'],
    [apiError(400, 'VALIDATION_ERROR'), 'validation.image_type'],
    [apiError(403, 'FORBIDDEN'), 'error.forbidden'],
  ])(
    'lỗi %#: hiện %s, gỡ khối chờ, nội dung giữ nguyên',
    async (error, key) => {
      const { fixture, component, editor, choose, errorText, placeholder } =
        await setup();
      const upload = uploadReturnsSubject();
      await choose(png());
      upload.error(error);
      await fixture.whenStable();
      expect(errorText()).toBe(key);
      expect(placeholder()).toBeNull();
      expect(component.uploading()).toBe(false);
      expect(editorHtml(editor)).toBe('<p>ab</p>');
    },
  );

  it('chọn ảnh khác thì xóa lỗi cũ', async () => {
    const { choose, errorText } = await setup();
    await choose(png('anh.gif'));
    expect(errorText()).not.toBeNull();
    uploadReturnsSubject();
    await choose(png());
    expect(errorText()).toBeNull();
  });
});
