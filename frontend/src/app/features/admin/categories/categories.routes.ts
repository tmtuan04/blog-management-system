import { Routes } from '@angular/router';

/**
 * Quản lý danh mục (docs/phase-4-frontend.md mục 4.4, UC15), nạp lười trong nhóm admin-layout của app.routes.ts,
 * guard và quyền (`roleGuard`, `super_admin`) đặt ở route cha.
 */
const routes: Routes = [
  {
    path: '',
    title: 'admin.categories.title',
    loadComponent: () =>
      import('./categories-page.component').then(
        (m) => m.CategoriesPageComponent,
      ),
  },
];

export default routes;
