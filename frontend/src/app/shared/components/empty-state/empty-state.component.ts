import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Khối trạng thái rỗng (`.empty-state`): icon, tiêu đề, câu mô tả, nút tùy chọn (nội dung bên trong thẻ).
 *
 * @example
 * <app-empty-state icon="bi-translate" title="post.empty_language_title" text="post.empty_language_text" />
 * <app-empty-state icon="bi-file-earmark-text" title="admin.posts.empty_title">
 *   <a class="btn btn-primary" routerLink="/admin/posts/new">{{ 'menu.write' | translate }}</a>
 * </app-empty-state>
 */
@Component({
  selector: 'app-empty-state',
  imports: [TranslatePipe],
  host: { class: 'd-block' },
  template: `
    <div class="empty-state">
      <i class="bi empty-state__icon" [class]="icon()" aria-hidden="true"></i>
      <h2 class="empty-state__title">{{ title() | translate: params() }}</h2>
      @if (text(); as text) {
        <p class="empty-state__text">{{ text | translate: params() }}</p>
      }
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyStateComponent {
  /** Class Bootstrap Icons, ví dụ `bi-translate` */
  readonly icon = input.required<string>();
  /** Key dịch của tiêu đề */
  readonly title = input.required<string>();
  /** Key dịch của câu mô tả */
  readonly text = input<string>();
  /** Tham số dịch cho cả tiêu đề và mô tả, ví dụ `{ q: keyword }` */
  readonly params = input<Record<string, unknown>>();
}
