import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';

/**
 * Sửa bài `/admin/posts/:id/edit` (UC13, việc A5; docs/phase-4-frontend.md mục 4.3).
 * Chuyển từ `html/admin/post-edit.html`. Route khai báo trong app.routes.ts (ngoài admin-layout,
 * `roleGuard` blog_owner); màn tự bọc nội dung trong `<app-editor-layout>`.
 */
@Component({
  selector: 'app-post-edit-page',
  imports: [TranslatePipe, EditorLayoutComponent],
  templateUrl: './post-edit-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditPageComponent {
  /** `:id` của route (withComponentInputBinding) */
  readonly id = input.required<string>();
}
