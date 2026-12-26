import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

/**
 * Quản lý bài viết (docs/phase-4-frontend.md mục 4.3), nạp lười trong nhóm admin-layout của app.routes.ts,
 * guard và quyền (`roleGuard`, `blog_owner`) đặt ở route cha.
 * `/admin/posts/new`, `/admin/posts/:id/edit` (A5, `features/admin/post-form/`) không đặt ở đây: màn soạn bài
 * nằm ngoài admin-layout, khai báo thẳng trong app.routes.ts.
 */
const routes: Routes = [
  {
    path: '',
    // Super Admin thấy bài của mọi người nên tiêu đề khác
    title: () =>
      inject(AuthService).isSuperAdmin()
        ? 'admin.posts.title_all'
        : 'admin.posts.title',
    loadComponent: () =>
      import('./admin-posts-page.component').then(
        (m) => m.AdminPostsPageComponent,
      ),
  },
];

export default routes;
