import { Routes } from '@angular/router';

/**
 * Quản lý người dùng (docs/phase-4-frontend.md mục 4.4, UC14), nạp lười trong nhóm admin-layout của app.routes.ts,
 * guard và quyền (`roleGuard`, `super_admin`) đặt ở route cha.
 */
const routes: Routes = [
  {
    path: '',
    title: 'admin.users.title',
    loadComponent: () =>
      import('./users-page.component').then((m) => m.UsersPageComponent),
  },
];

export default routes;
