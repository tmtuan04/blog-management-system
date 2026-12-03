import { Routes } from '@angular/router';
import { guestGuard } from '../../core/auth/auth.guard';

/**
 * Tài khoản (docs/phase-4-frontend.md mục 4.2), nạp lười trong nhóm auth-layout của app.routes.ts.
 * A6 thêm: 'register', 'forgot-password', 'reset-password' (có guestGuard), 'oauth/callback' (không guard).
 */
const routes: Routes = [
  {
    path: 'login',
    title: 'auth.login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./login/login-page.component').then((m) => m.LoginPageComponent),
  },
];

export default routes;
