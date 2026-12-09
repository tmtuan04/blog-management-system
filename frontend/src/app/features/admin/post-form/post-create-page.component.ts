import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';

/**
 * Viết bài mới `/admin/posts/new` (UC13, việc A5; docs/phase-4-frontend.md mục 4.3).
 * Chuyển từ `html/admin/post-create.html`. Route khai báo trong app.routes.ts (ngoài admin-layout,
 * `roleGuard` blog_owner); màn tự bọc nội dung trong `<app-editor-layout>`.
 */
@Component({
  selector: 'app-post-create-page',
  imports: [TranslatePipe, EditorLayoutComponent],
  templateUrl: './post-create-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCreatePageComponent {}
