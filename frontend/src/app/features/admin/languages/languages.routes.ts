import { Routes } from '@angular/router';

/**
 * Quản lý ngôn ngữ (docs/phase-4-frontend.md mục 4.4, UC16), nạp lười trong nhóm admin-layout của app.routes.ts,
 * guard và quyền (`roleGuard`, `super_admin`) đặt ở route cha.
 */
const routes: Routes = [
  {
    path: '',
    title: 'admin.languages.title',
    loadComponent: () =>
      import('./languages-page.component').then(
        (m) => m.LanguagesPageComponent,
      ),
  },
];

export default routes;
