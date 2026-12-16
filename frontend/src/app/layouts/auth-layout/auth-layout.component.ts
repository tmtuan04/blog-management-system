import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { switchMap } from 'rxjs';
import { LanguageService } from '../../core/i18n/language.service';
import { StaticPagesService } from '../../core/public/static-pages.service';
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
        <!-- Trang bị ẩn thì không có link (UC11) -->
        @for (link of staticPages.footerLinks(); track link.key) {
          <a [routerLink]="['/pages', link.key]">{{
            link.label | translate
          }}</a>
        }
      </footer>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayoutComponent {
  protected readonly staticPages = inject(StaticPagesService);

  constructor() {
    toObservable(inject(LanguageService).current)
      .pipe(
        switchMap(() => this.staticPages.refresh()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }
}
