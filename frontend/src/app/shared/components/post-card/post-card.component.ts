import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PostCard } from '../../../core/models/post-card.model';
import { LocalDatePipe } from '../../pipes/local-date.pipe';
import { UploadUrlPipe } from '../../pipes/upload-url.pipe';
import { AvatarComponent } from '../avatar/avatar.component';

/**
 * - `default`: trang chủ, danh mục, tìm kiếm. Tác giả · danh mục, tiêu đề h2, tóm tắt, ngày · lượt xem, ảnh phải.
 * - `grid`: "Bài viết cùng danh mục", đặt trong `.row.row-cols-1.row-cols-md-2 > .col`. Ảnh trên, tiêu đề h3.
 * - `compact`: sidebar "Đọc nhiều nhất". Không tóm tắt, không ngày, ảnh nhỏ bên phải.
 */
export type PostCardVariant = 'default' | 'grid' | 'compact';

/**
 * Thẻ bài viết (`.post-card` của `html/public/index.html`, docs/phase-4-frontend.md mục 3.7).
 * Đang tải thì dùng `<app-post-card-skeleton />`.
 *
 * @example
 * @for (post of posts(); track post.slug) { <app-post-card [post]="post" /> }
 */
@Component({
  selector: 'app-post-card',
  imports: [
    RouterLink,
    TranslatePipe,
    LocalDatePipe,
    UploadUrlPipe,
    AvatarComponent,
  ],
  templateUrl: './post-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCardComponent {
  readonly post = input.required<PostCard>();
  readonly variant = input<PostCardVariant>('default');
}

/**
 * Khung chờ của danh sách thẻ bài (`.post-card--skeleton` trong `.placeholder-glow`), screen reader bỏ qua.
 * @example @if (loading()) { <app-post-card-skeleton [count]="10" /> }
 */
@Component({
  selector: 'app-post-card-skeleton',
  host: { class: 'd-block placeholder-glow', 'aria-hidden': 'true' },
  template: `
    @for (i of slots(); track i) {
      <div class="post-card post-card--skeleton">
        <div class="post-card__body">
          <div class="post-card__author">
            <span class="placeholder avatar avatar--sm"></span
            ><span class="placeholder col-4"></span>
          </div>
          <span class="placeholder col-10 post-card__title"></span>
          <span class="placeholder col-12"></span>
          <span class="placeholder col-8"></span>
          <div class="post-card__meta">
            <span class="placeholder placeholder-sm col-3"></span>
          </div>
        </div>
        <span class="post-card__thumb placeholder"></span>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCardSkeletonComponent {
  readonly count = input(5);

  protected slots(): number[] {
    return Array.from({ length: this.count() }, (_, i) => i);
  }
}
