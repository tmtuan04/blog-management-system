import { CanDeactivateFn, Routes } from '@angular/router';
import type { PageEditPageComponent } from './page-edit-page.component';

/** Rời màn sửa khi còn thay đổi chưa lưu thì hỏi lại, như màn sửa bài */
const leaveGuard: CanDeactivateFn<PageEditPageComponent> = (page) =>
  page.confirmLeave();

/**
 * Quản lý trang tĩnh (docs/phase-4-frontend.md mục 4.4, UC18), nạp lười trong nhóm admin-layout của app.routes.ts,
 * guard và quyền (`roleGuard`, `super_admin`) đặt ở route cha.
 */
const routes: Routes = [
  {
    path: '',
    title: 'admin.pages.title',
    loadComponent: () =>
      import('./pages-page.component').then((m) => m.PagesPageComponent),
  },
  {
    path: ':key/edit',
    title: 'admin.page_edit.document_title',
    canDeactivate: [leaveGuard],
    loadComponent: () =>
      import('./page-edit-page.component').then((m) => m.PageEditPageComponent),
  },
];

export default routes;
