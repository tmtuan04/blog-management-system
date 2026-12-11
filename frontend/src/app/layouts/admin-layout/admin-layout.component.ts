import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  TemplateRef,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationStart,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { NgbOffcanvas } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageSwitcherComponent } from '../../shared/components/language-switcher/language-switcher.component';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { UserMenuComponent } from '../user-menu/user-menu.component';

/** `$grid-breakpoints.lg` của Bootstrap: từ đây sidebar là cột cố định (`.offcanvas-lg`) */
const SIDEBAR_STATIC_QUERY = '(min-width: 992px)';

/**
 * Layout mọi màn `/admin` trừ màn soạn bài (docs/phase-4-frontend.md mục 3.6).
 * Chuyển từ `html/_templates/admin.html`: sidebar hiện mục theo role, topbar.
 *
 * Màn hình con tự dựng `main.admin-content` (tiêu đề `.admin-page-header` + nội dung), để màn 403/404
 * tại chỗ thay được cả vùng nội dung.
 *
 * Sidebar: từ lg là `aside.offcanvas-lg` cố định bên trái như phase 2. Dưới lg nút ☰ mở cùng nội dung
 * đó trong NgbOffcanvas (ng-bootstrap không có offcanvas responsive).
 */
@Component({
  selector: 'app-admin-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgTemplateOutlet,
    TranslatePipe,
    LanguageSwitcherComponent,
    ThemeToggleComponent,
    UserMenuComponent,
  ],
  templateUrl: './admin-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLayoutComponent {
  protected readonly auth = inject(AuthService);
  private readonly offcanvas = inject(NgbOffcanvas);

  constructor() {
    // Chuyển trang (nút Back của trình duyệt) thì đóng menu
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.closeMenu());

    // Màn rộng ra tới lg khi menu đang mở: sidebar cố định đã hiện, đóng bản offcanvas.
    // matchMedia gọi kiểu tùy chọn: jsdom của unit test không có hàm này
    const media =
      inject(DOCUMENT).defaultView?.matchMedia?.(SIDEBAR_STATIC_QUERY);
    if (media) {
      const onChange = (event: MediaQueryListEvent) => {
        if (event.matches) this.closeMenu();
      };
      media.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() =>
        media.removeEventListener('change', onChange),
      );
    }
  }

  protected openMenu(content: TemplateRef<unknown>): void {
    this.offcanvas.open(content, {
      position: 'start',
      panelClass: 'admin-sidebar',
      ariaLabelledBy: 'adminSidebarLabel',
    });
  }

  /** Bấm một mục của sidebar, kể cả mục của trang đang mở (router không chuyển trang): đóng menu mobile */
  protected closeMenu(): void {
    if (this.offcanvas.hasOpenOffcanvas()) this.offcanvas.dismiss();
  }
}
