/**
 * Một danh mục của `GET /categories` (`PublicCategoryDto` của backend).
 * Tên và slug theo ngôn ngữ đang chọn (Accept-Language), `postCount` là số bài đã đăng ở ngôn ngữ đó.
 */
export interface PublicCategory {
  id: number;
  name: string;
  slug: string;
  postCount: number;
}
