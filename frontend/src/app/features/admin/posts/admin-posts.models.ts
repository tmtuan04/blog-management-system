/** Trạng thái của một bản dịch, theo `POST_STATUSES` của backend */
export type PostStatus = 'draft' | 'published' | 'archived';

export const POST_STATUSES: readonly PostStatus[] = [
  'draft',
  'published',
  'archived',
];

/** Một dòng của `GET /admin/posts`, theo `AdminPostListItemDto` */
export interface AdminPostListItem {
  id: number;
  /** Tiêu đề bản gốc */
  title: string;
  /** Mã ngôn ngữ gốc, ví dụ `vi` */
  languageCode: string;
  author: AuthorOption;
  /** Tên danh mục theo ngôn ngữ mặc định */
  category: { id: number; name: string };
  /** Đường dẫn trong uploads/ (hiện qua pipe `uploadUrl`), `null` nếu không có ảnh */
  thumbnail: string | null;
  /** Mọi bản dịch kèm trạng thái và slug (link "Xem trên blog"), bản gốc đứng đầu */
  translations: { code: string; status: PostStatus; slug: string }[];
  /** ISO 8601, lớn nhất giữa bài và các bản dịch */
  updatedAt: string;
}

/** `GET /admin/posts/counts`, theo `AdminPostCountsDto`: số bài theo trạng thái bản gốc */
export interface PostStatusCounts {
  /** Tổng ba trạng thái */
  all: number;
  draft: number;
  published: number;
  archived: number;
}

/** Bộ lọc dùng chung cho danh sách và số đếm (`AdminPostCountsQueryDto`) */
export interface AdminPostFilters {
  /** Bài có bản dịch ở ngôn ngữ này */
  language?: string;
  categoryId?: number;
  /** Ô lọc tác giả, chỉ Super Admin thấy */
  authorId?: number;
  /** Tìm trong tiêu đề mọi bản dịch, tối đa 100 ký tự */
  q?: string;
}

/** Query của `GET /admin/posts` (`AdminPostQueryDto`): bộ lọc + tab trạng thái + phân trang */
export interface AdminPostQuery extends AdminPostFilters {
  /** Theo trạng thái bản gốc; bỏ trống là tab "Tất cả" */
  status?: PostStatus;
  page?: number;
}

/** Tác giả của bài; cũng là một mục của `GET /admin/posts/authors` (`AdminPostAuthorDto`) */
export interface AuthorOption {
  id: number;
  fullName: string;
}

/** Một mục của ô lọc danh mục, theo `PublicCategoryDto` của `GET /categories` (tên theo ngôn ngữ đang chọn) */
export interface CategoryOption {
  id: number;
  name: string;
}
