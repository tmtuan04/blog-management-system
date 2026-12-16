import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { roleGuard } from './core/auth/role.guard';
import { ErrorPageComponent } from './features/errors/error-page.component';
import { postEditLeaveGuard } from './features/admin/post-form/post-edit-leave.guard';
import { AdminLayoutComponent } from './layouts/admin-layout/admin-layout.component';
import { AuthLayoutComponent } from './layouts/auth-layout/auth-layout.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';

/**
 * Route gốc (docs/phase-4-frontend.md mục 3.6; route, quyền, người làm từng màn ở mục 4).
 *
 * Mỗi nhóm dưới đây là một layout, màn hình là route con của nhóm. Nạp lười:
 * - Khu vực nhiều màn: `features/<khu vực>/<khu vực>.routes.ts` export default Routes, rồi
 *   `{ path: 'categories', loadChildren: () => import('./features/categories/categories.routes') }`.
 * - Màn đơn lẻ: `{ path: 'search', title: 'common.search', loadComponent: () => import('...') }`.
 * - `title` là key dịch (TranslatedTitleStrategy). Màn có tiêu đề theo dữ liệu thì bỏ `title`, dùng `PageTitle`.
 *
 * Thứ tự các nhóm có ý nghĩa, không đổi:
 * - Nhóm public đứng đầu vì giữ trang chủ `''`: nhóm `path: ''` nào đứng trước sẽ nhận URL `/`.
 * - `**` đứng cuối, ngoài mọi nhóm: đặt trong một nhóm thì các nhóm sau không bao giờ khớp.
 */
export const routes: Routes = [
  // Trang đọc blog, tìm kiếm, trang tĩnh, hồ sơ (mục 4.1, 4.2):
  // '' (C2), 'categories/:slug' (C3), 'posts/:slug' (A3), 'search' (A7), 'pages/:key' (B6),
  // 'profile' + authGuard (B1)
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'menu.home',
        loadComponent: () =>
          import('./features/home/home-page.component').then(
            (m) => m.HomePageComponent,
          ),
      },
      // roleGuard hiện màn này khi thiếu quyền, URL trên thanh địa chỉ giữ nguyên (FORBIDDEN_PATH)
      {
        path: '403',
        component: ErrorPageComponent,
        data: { code: 403 },
        title: 'error.forbidden_title',
      },

      // Không khai báo `title`: màn tự đặt tên danh mục bằng PageTitle
      {
        path: 'categories/:slug',
        loadComponent: () =>
          import('./features/categories/category-page.component').then(
            (m) => m.CategoryPageComponent,
          ),
      },

      // Không khai báo `title`: màn tự đặt tiêu đề bài bằng PageTitle
      {
        path: 'posts/:slug',
        loadComponent: () =>
          import('./features/posts/post-detail-page.component').then(
            (m) => m.PostDetailPageComponent,
          ),
      },
      // Không khai báo `title`: màn tự đặt tiêu đề trang bằng PageTitle
      {
        path: 'pages/:key',
        loadComponent: () =>
          import('./features/pages/static-page.component').then(
            (m) => m.StaticPageComponent,
          ),
      },
      {
        path: 'search',
        title: 'common.search',
        loadComponent: () =>
          import('./features/search/search-page.component').then(
            (m) => m.SearchPageComponent,
          ),
      },
      {
        path: 'profile',
        title: 'profile.title',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/profile/profile-page.component').then(
            (m) => m.ProfilePageComponent,
          ),
      },
    ],
  },

  // Tài khoản (mục 4.2): route khai báo trong features/auth/auth.routes.ts: 'login' (A1), 'register',
  // 'forgot-password', 'reset-password' (A6) có guestGuard; 'oauth/callback' (A6)
  {
    path: '',
    component: AuthLayoutComponent,
    children: [
      { path: '', loadChildren: () => import('./features/auth/auth.routes') },
    ],
  },

  // Quản trị (mục 4.3, 4.4). Route con thêm roleGuard + data.roles: ['blog_owner'] cho 'posts/**',
  // ['super_admin'] cho 'users', 'categories', 'languages', 'pages/**'
  {
    path: 'admin',
    canActivate: [authGuard],
    children: [
      // Màn soạn bài (A5) đặt ở đây, ngoài admin-layout: màn tự bọc nội dung trong <app-editor-layout>.
      // Đứng trước nhóm admin-layout để 'posts/new' không bị coi là route con của 'posts'.
      {
        path: 'posts/new',
        title: 'admin.post_form.create_title',
        canActivate: [roleGuard],
        data: { roles: ['blog_owner'] },
        loadComponent: () =>
          import('./features/admin/post-form/post-create-page.component').then(
            (m) => m.PostCreatePageComponent,
          ),
      },
      {
        path: 'posts/:id/edit',
        title: 'admin.post_form.edit_title',
        canActivate: [roleGuard],
        canDeactivate: [postEditLeaveGuard],
        data: { roles: ['blog_owner'] },
        loadComponent: () =>
          import('./features/admin/post-form/post-edit-page.component').then(
            (m) => m.PostEditPageComponent,
          ),
      },
      {
        path: '',
        component: AdminLayoutComponent,
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'posts' },
          {
            path: 'posts',
            canActivate: [roleGuard],
            data: { roles: ['blog_owner'] },
            loadChildren: () => import('./features/admin/posts/posts.routes'),
          },
          {
            path: 'categories',
            canActivate: [roleGuard],
            data: { roles: ['super_admin'] },
            loadChildren: () =>
              import('./features/admin/categories/categories.routes'),
          },
          {
            path: 'languages',
            canActivate: [roleGuard],
            data: { roles: ['super_admin'] },
            loadChildren: () =>
              import('./features/admin/languages/languages.routes'),
          },
          {
            path: 'users',
            canActivate: [roleGuard],
            data: { roles: ['super_admin'] },
            loadChildren: () => import('./features/admin/users/users.routes'),
          },
          {
            path: 'pages',
            canActivate: [roleGuard],
            data: { roles: ['super_admin'] },
            loadChildren: () => import('./features/admin/pages/pages.routes'),
          },
        ],
      },
    ],
  },

  // Mọi URL không khớp: màn 404 trong layout public, URL giữ nguyên
  {
    path: '**',
    component: PublicLayoutComponent,
    children: [
      {
        path: '',
        component: ErrorPageComponent,
        data: { code: 404 },
        title: 'error.not_found_title',
      },
    ],
  },
];
