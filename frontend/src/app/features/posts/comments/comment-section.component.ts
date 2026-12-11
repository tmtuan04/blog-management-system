import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Khối bình luận dưới bài (UC08, `comment-section` của `html/public/post-detail.html`),
 * đặt trong màn chi tiết bài `/posts/:slug`.
 *
 * Hiện mới là khung do A3 chừa sẵn: section và tiêu đề `#comments` (đích của link số bình luận
 * trên đầu bài). Phần thân (đăng nhập để bình luận, form, danh sách, trả lời 1 cấp, xóa,
 * empty-state) do việc B5 làm (docs/phase-4-frontend.md mục 4.1, 8.3).
 *
 * Đổi ngôn ngữ mà bài có bản dịch trùng slug thì màn giữ component này, chỉ đổi input:
 * dữ liệu phải tải theo `translationId()`, không chỉ lúc khởi tạo.
 *
 * @example
 * <app-comment-section [translationId]="post.translationId"
 *   [commentCount]="post.commentCount" [canDeleteComments]="post.canDeleteComments" />
 */
@Component({
  selector: 'app-comment-section',
  imports: [TranslatePipe],
  templateUrl: './comment-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentSectionComponent {
  /** Id bản dịch đang xem: `GET`, `POST /post-translations/:id/comments` */
  readonly translationId = input.required<number>();
  /**
   * Số bình luận lúc tải bài, gồm cả trả lời (`commentCount` của `GET /posts/:slug`).
   * Không lấy từ API bình luận: API đó phân trang theo bình luận gốc.
   */
  readonly commentCount = input.required<number>();
  /** Người đang xem là tác giả bài hoặc Super Admin. Từng bình luận vẫn có `canDelete` riêng */
  readonly canDeleteComments = input(false);
}
