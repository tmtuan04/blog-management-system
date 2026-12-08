import { Editor } from '@tiptap/core';
import { editorExtensions, editorHtml } from './rich-text-editor.extensions';

/** HTML Tiptap xuất ra sau khi nạp `html` với cấu hình của editor */
function roundTrip(html: string): string {
  const editor = new Editor({
    element: null,
    extensions: editorExtensions({ placeholder: () => '' }),
    content: html,
  });
  const result = editor.getHTML();
  editor.destroy();
  return result;
}

describe('editorExtensions', () => {
  it('giữ các định dạng của thanh công cụ', () => {
    const html = roundTrip(
      '<h2>H2</h2><h3>H3</h3>' +
        '<p><strong>đậm</strong> <em>nghiêng</em> <u>gạch</u> <code>mã</code></p>' +
        '<ul><li><p>một</p></li></ul><ol><li><p>hai</p></li></ol>' +
        '<blockquote><p>trích</p></blockquote><pre><code>khối mã</code></pre>',
    );
    for (const tag of [
      '<h2>',
      '<h3>',
      '<strong>',
      '<em>',
      '<u>',
      '<code>',
      '<ul>',
      '<ol>',
      '<li>',
      '<blockquote>',
      '<pre>',
    ]) {
      expect(html).toContain(tag);
    }
  });

  it('b, i đổi thành strong, em như backend lưu', () => {
    expect(roundTrip('<p><b>a</b><i>b</i></p>')).toBe(
      '<p><strong>a</strong><em>b</em></p>',
    );
  });

  it('thẻ ngoài danh sách của backend bị đổi hoặc bỏ', () => {
    const html = roundTrip(
      '<h1>Tiêu đề</h1><hr><p><s>gạch ngang</s> <span style="color:red">màu</span></p><h4>nhỏ</h4>',
    );
    expect(html).not.toMatch(/<(h1|h4|hr|s|span)[\s>]/);
    expect(html).not.toContain('style=');
    expect(html).toContain('Tiêu đề');
    expect(html).toContain('gạch ngang');
  });

  it('link http(s), mailto: giữ href, rel giống backend, không thêm target', () => {
    const html = roundTrip(
      '<p><a href="https://angular.dev">web</a> <a href="mailto:a@b.vn">mail</a></p>',
    );
    expect(html).toContain('href="https://angular.dev"');
    expect(html).toContain('href="mailto:a@b.vn"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('target=');
  });

  it('link javascript:, data:, đường dẫn tương đối: bỏ link, giữ chữ', () => {
    const html = roundTrip(
      '<p><a href="javascript:alert(1)">x</a><a href="data:text/html,hi">y</a><a href="/admin">z</a></p>',
    );
    expect(html).not.toContain('<a');
    expect(html).toContain('xyz');
  });

  it('ảnh là khối riêng, chỉ giữ src và alt; không nhận ảnh base64', () => {
    expect(
      roundTrip(
        '<img src="/uploads/images/a.webp" alt="Ảnh"><img src="data:image/png;base64,AAAA">',
      ),
    ).toBe('<img src="/uploads/images/a.webp" alt="Ảnh">');
  });
});

describe('editorHtml', () => {
  function valueOf(html: string): string {
    const editor = new Editor({
      element: null,
      extensions: editorExtensions({ placeholder: () => '' }),
      content: html,
    });
    const result = editorHtml(editor);
    editor.destroy();
    return result;
  }

  it.each(['', '<p></p>', '<p></p><p></p>'])(
    'không có nội dung (%s) thì rỗng',
    (html) => expect(valueOf(html)).toBe(''),
  );

  it('bỏ đoạn trống ở cuối, giữ đoạn trống ở giữa', () => {
    expect(valueOf('<h2>a</h2><p></p><p>b</p><p></p><p></p>')).toBe(
      '<h2>a</h2><p></p><p>b</p>',
    );
  });

  it('khối mã bỏ class ngôn ngữ (backend bỏ class khi lưu)', () => {
    expect(
      valueOf(
        '<pre><code class="language-ts">const x = 1;</code></pre><p>a</p>',
      ),
    ).toBe('<pre><code>const x = 1;</code></pre><p>a</p>');
  });

  it('chỉ có ảnh vẫn là có nội dung', () => {
    expect(valueOf('<img src="/uploads/images/a.webp">')).toBe(
      '<img src="/uploads/images/a.webp">',
    );
  });
});
