import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageSwitcherComponent } from '../../shared/components/language-switcher/language-switcher.component';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';

/**
 * Layout đăng nhập, đăng ký, quên/đặt lại mật khẩu, OAuth callback (docs/phase-4-frontend.md mục 3.6).
 * Chuyển từ `html/_templates/auth.html`. Màn hình con chỉ dựng `.auth-card` (layout có sẵn `main.auth-layout__main`).
 */
@Component({
  selector: 'app-auth-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    TranslatePipe,
    LanguageSwitcherComponent,
    ThemeToggleComponent,
  ],
  template: `
    <div class="auth-layout">
      <header class="auth-layout__header">
        <a class="brand" routerLink="/">{{ 'common.site_name' | translate }}</a>
        <div class="d-flex align-items-center gap-1">
          <app-language-switcher />
          <app-theme-toggle />
        </div>
      </header>

      <main class="auth-layout__main">
        <router-outlet />
      </main>

      <footer class="auth-layout__footer">
        <!-- B6: link lấy từ GET /pages, trang bị ẩn thì không hiện (UC11) -->
        <a routerLink="/pages/about">{{ 'footer.about' | translate }}</a>
        <a routerLink="/pages/contact">{{ 'footer.contact' | translate }}</a>
        <a routerLink="/pages/privacy">{{ 'footer.privacy' | translate }}</a>
      </footer>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayoutComponent {}
