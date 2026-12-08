import { Extensions } from '@tiptap/core';
import { Image as ImageExtension } from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { StarterKit } from '@tiptap/starter-kit';

/** Link chỉ nhận `http://`, `https://`, `mailto:` (docs/phase-4-frontend.md mục 3.8, giống `HREF_PATTERN` của backend) */
export const ALLOWED_HREF = /^(https?:|mailto:)/i;

export interface EditorExtensionOptions {
  /** Chữ placeholder đã dịch, gọi lại mỗi lần vẽ để đổi theo ngôn ngữ */
  placeholder: () => string;
}

/**
 * Chỉ bật định dạng nằm trong danh sách thẻ `sanitizeRichText` của backend giữ lại (phase 3 mục 3.7):
 * `p, h2, h3, strong, em, u, ul, ol, li, blockquote, a, img, pre, code, br`. Nội dung dán vào có thẻ khác
 * (`h1`, `hr`, `s`, `span`...) bị Tiptap đổi hoặc bỏ ngay lúc soạn, nên HTML gửi đi giống HTML backend lưu.
 */
export function editorExtensions(options: EditorExtensionOptions): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      // Không có trong danh sách thẻ của backend: tắt để gõ `---`, `~~` không sinh ra hr, s
      horizontalRule: false,
      strike: false,
      link: {
        openOnClick: false,
        isAllowedUri: (url) => ALLOWED_HREF.test(url.trim()),
        // Backend luôn đặt rel này và chỉ giữ target="_blank": không thêm target để HTML không đổi khi lưu
        HTMLAttributes: { target: null, rel: 'noopener noreferrer' },
      },
    }),
    // Ảnh là khối riêng, không nằm trong <p>. Không nhận ảnh base64: ảnh luôn qua POST /uploads/images
    ImageExtension.configure({ inline: false, allowBase64: false }),
    Placeholder.configure({ placeholder: () => options.placeholder() }),
  ];
}
