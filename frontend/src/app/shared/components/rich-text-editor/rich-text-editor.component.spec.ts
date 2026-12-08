import { TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { EditorLinkResult } from './editor-link-dialog.component';
import { RichTextEditorComponent } from './rich-text-editor.component';
import { editorHtml } from './rich-text-editor.extensions';

describe('RichTextEditorComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
  });

  function render() {
    const fixture = TestBed.createComponent(RichTextEditorComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('thẻ host mang class editor để appInvalid gắn .is-invalid đúng chỗ', () => {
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

  // jsdom không tính bố cục, Range thiếu các hàm này: ProseMirror gọi chúng khi cuộn tới con trỏ sau focus()
  beforeAll(() => {
    const range = Range.prototype as Partial<Range>;
    range.getClientRects ??= () => [] as unknown as DOMRectList;
    range.getBoundingClientRect ??= () =>
      ({
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: 0,
        height: 0,
      }) as DOMRect;
  });

  beforeEach(() => {
    openModal.mockReset();
    dialogOpen.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: NgbModal, useValue: { open: openModal } },
      ],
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
