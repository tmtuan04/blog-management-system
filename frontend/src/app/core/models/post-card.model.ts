/**
 * Thẻ bài viết ở trang chủ, danh mục, tìm kiếm, bài liên quan, sidebar (UC05, UC07, UC19).
 * Theo `PublicPostCardDto` của backend (`GET /posts`, `/posts/popular`, `/categories/:slug/posts`, `/search`).
 */
export interface PostCard {
  /** Slug của bản dịch ở ngôn ngữ đang chọn */
  slug: string;
  title: string;
  excerpt: string | null;
  /** Đường dẫn trong uploads/ (hiện qua pipe `uploadUrl`), `null` nếu không có ảnh */
  thumbnail: string | null;
  /** `null` nếu danh mục chưa có tên ở ngôn ngữ đang chọn lẫn ngôn ngữ mặc định */
  category: { name: string; slug: string } | null;
  author: { fullName: string; avatar: string | null };
  /** ISO 8601 UTC */
  publishedAt: string | null;
  viewCount: number;
  readingMinutes: number;
}
