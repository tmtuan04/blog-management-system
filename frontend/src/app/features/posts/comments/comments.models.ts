/** Người viết bình luận (`CommentAuthorDto` của backend) */
export interface CommentAuthor {
  fullName: string;
  /** Đường dẫn trong uploads/, `null` nếu chưa có ảnh */
  avatar: string | null;
  /** Người viết cũng là tác giả bài: hiện huy hiệu "Tác giả" */
  isPostAuthor: boolean;
}

/** Một bình luận (`CommentDto`), UC08 */
export interface PostComment {
  id: number;
  /** `null` là bình luận gốc */
  parentId: number | null;
  /** Văn bản thuần: hiện bằng `{{ }}`, không bao giờ `innerHTML` */
  content: string;
  /** ISO 8601 UTC */
  createdAt: string;
  author: CommentAuthor;
  /** Người đang xem là người viết, tác giả bài hoặc Super Admin; khách thì `false` */
  canDelete: boolean;
}

/** Bình luận gốc kèm toàn bộ trả lời, cũ nhất trước (`CommentThreadDto`) */
export interface CommentThread extends PostComment {
  replies: PostComment[];
}

/** Body của `POST /post-translations/:id/comments` */
export interface NewComment {
  content: string;
  /** Id bình luận gốc được trả lời; bỏ trống là bình luận gốc */
  parentId?: number;
}
