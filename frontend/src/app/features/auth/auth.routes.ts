import { Routes } from '@angular/router';
import { guestGuard } from '../../core/auth/auth.guard';

/**
 * Tài khoản (docs/phase-4-frontend.md mục 4.2), nạp lười trong nhóm auth-layout của app.routes.ts.
 * Màn cho khách có guestGuard (đã đăng nhập thì về `/`). `oauth/callback` không có guard:
 * backend chuyển về đây sau Google / GitHub, kể cả khi trình duyệt còn phiên cũ.
 */
const routes: Routes = [
  {
    path: 'login',
    title: 'auth.login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./login/login-page.component').then((m) => m.LoginPageComponent),
  },
  {
    path: 'register',
    title: 'auth.register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./register/register-page.component').then(
        (m) => m.RegisterPageComponent,
      ),
  },
  {
    path: 'forgot-password',
    title: 'auth.forgot_page_title',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./forgot-password/forgot-password-page.component').then(
        (m) => m.ForgotPasswordPageComponent,
      ),
  },
  {
    path: 'reset-password',
    title: 'auth.reset_page_title',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./reset-password/reset-password-page.component').then(
        (m) => m.ResetPasswordPageComponent,
      ),
  },
  {
    path: 'oauth/callback',
    title: 'auth.login',
    loadComponent: () =>
      import('./oauth-callback/oauth-callback-page.component').then(
        (m) => m.OauthCallbackPageComponent,
      ),
  },
];

export default routes;
