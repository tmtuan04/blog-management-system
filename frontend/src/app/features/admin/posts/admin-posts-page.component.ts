import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Màn mẫu danh sách admin `/admin/posts` (UC13, A2), markup theo `html/admin/posts.html`.
 * Màn danh sách admin khác (B2, B3, B4) copy theo màn này.
 */
@Component({
  selector: 'app-admin-posts-page',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './admin-posts-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPostsPageComponent {}
