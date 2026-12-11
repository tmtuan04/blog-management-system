import { PostCard } from '../../core/models/post-card.model';

/** Một ngôn ngữ đang hoạt động mà bài có bản dịch published, theo `PostAvailableLanguageDto` (UC06, UC09) */
export interface PostAvailableLanguage {
  /** Mã ngôn ngữ, ví dụ `vi` */
  code: string;
  name: string;
  /** Slug của bản dịch ở ngôn ngữ này, để chuyển sang `/posts/:slug` khi đổi ngôn ngữ */
  slug: string;
}

/**
 * Chi tiết bài ở ngôn ngữ đang chọn, theo `PublicPostDetailDto` (`GET /posts/:slug`, UC06).
 * Các field chung với thẻ bài (`slug`, `title`, tác giả, danh mục, lượt xem...) lấy từ `PostCard`.
 */
export interface PostDetail extends PostCard {
  /** Id bản dịch, truyền cho khối bình luận (UC08) */
  translationId: number;
  /** HTML đã lọc XSS khi lưu, hiện bằng `[innerHTML]` trong `.prose` */
  content: string;
  /** Số bình luận của bản dịch này, gồm cả trả lời */
  commentCount: number;
  /** Gồm cả ngôn ngữ đang xem; ngôn ngữ mặc định đứng đầu */
  availableLanguages: PostAvailableLanguage[];
  /** Người đang xem là tác giả bài hoặc Super Admin; khách thì `false` */
  canDeleteComments: boolean;
}
