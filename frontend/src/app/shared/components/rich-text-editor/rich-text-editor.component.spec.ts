import { TestBed } from '@angular/core/testing';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { RichTextEditorComponent } from './rich-text-editor.component';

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
