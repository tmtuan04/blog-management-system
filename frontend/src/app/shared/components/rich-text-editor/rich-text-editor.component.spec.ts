import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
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
