import { PostStatus } from '../posts/admin-posts.models';

/**
 * Kiểu dữ liệu của màn soạn bài (UC13, việc A5), theo DTO trong backend/src/modules/posts/dto/
 * (docs/phase-3-backend.md mục 4.5).
 */

/** Một bản dịch trong `AdminPostDetail`, theo `AdminPostTranslationDto` */
export interface AdminPostTranslation {
  /** Mã ngôn ngữ, ví dụ `en` */
  code: string;
  /** Bản ở ngôn ngữ gốc của bài (bản gốc) */
  isOriginal: boolean;
  title: string;
  /** Sinh từ tiêu đề, đổi khi sửa tiêu đề: cập nhật từ response sau khi lưu */
  slug: string;
  excerpt: string | null;
  /** HTML đã qua `sanitizeRichText` của backend */
  content: string;
  status: PostStatus;
  viewCount: number;
  /** ISO 8601, ghi lần đầu chuyển sang `published` và giữ nguyên sau đó; `null` nếu chưa đăng lần nào */
  publishedAt: string | null;
  /** ISO 8601 */
  updatedAt: string;
}

/**
 * Bài kèm mọi bản dịch (kể cả ở ngôn ngữ đã tắt), theo `AdminPostDetailDto`.
 * Trả về từ `GET /admin/posts/:id` và từ mọi route tạo/sửa bài hoặc bản dịch.
 */
export interface AdminPostDetail {
  id: number;
  /** Mã ngôn ngữ gốc, không đổi được sau khi tạo */
  languageCode: string;
  /** Tên danh mục theo ngôn ngữ mặc định */
  category: { id: number; name: string };
  /** Đường dẫn trong uploads/ (hiện qua pipe `uploadUrl`), `null` nếu không có ảnh */
  thumbnail: string | null;
  /** Bản gốc đứng đầu */
  translations: AdminPostTranslation[];
  /** ISO 8601 */
  createdAt: string;
  /** ISO 8601, của bảng posts (phần dùng chung) */
  updatedAt: string;
}

/** Các trường theo ngôn ngữ, theo `TranslationFieldsDto`: dùng cho bản gốc và bản dịch */
export interface TranslationFields {
  /** 5-255 ký tự */
  title: string;
  /** Tối đa 500 ký tự. Khi sửa: `''` là bỏ tóm tắt */
  excerpt?: string;
  /** HTML từ `rich-text-editor` */
  content: string;
  status: PostStatus;
}

/** Body `POST /admin/posts`, theo `CreatePostDto`: bài + bản gốc. Lỗi của bản gốc có field `translation.<tên>` */
export interface CreatePostBody {
  /** Ngôn ngữ gốc, phải đang hoạt động */
  languageCode: string;
  categoryId: number;
  /** Đường dẫn trả về từ `POST /uploads/images`; bỏ trống là không có ảnh */
  thumbnail?: string;
  translation: TranslationFields;
}

/** Body `PATCH /admin/posts/:id`, theo `UpdatePostDto`. Không nhận `languageCode` */
export interface UpdatePostBody {
  categoryId?: number;
  /** Không gửi: giữ ảnh cũ. `null`: bỏ ảnh. Đường dẫn mới: đổi ảnh */
  thumbnail?: string | null;
}

/** Body `POST /admin/posts/:id/translations`, theo `CreateTranslationDto` */
export interface CreateTranslationBody extends TranslationFields {
  /** Phải đang hoạt động, khác ngôn ngữ gốc; đã có bản dịch ở ngôn ngữ này thì 409 */
  languageCode: string;
}

/** Body `PATCH /admin/posts/:id/translations/:code`, theo `UpdateTranslationDto`: trường không gửi thì giữ nguyên */
export type UpdateTranslationBody = Partial<TranslationFields>;
