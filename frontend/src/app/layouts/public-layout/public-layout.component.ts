import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  NavigationStart,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { NgbCollapse, NgbOffcanvas } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { returnUrlParams } from '../../core/auth/return-url';
import { LanguageService } from '../../core/i18n/language.service';
import { StaticPagesService } from '../../core/public/static-pages.service';
import { LanguageSwitcherComponent } from '../../shared/components/language-switcher/language-switcher.component';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { UserMenuComponent } from '../user-menu/user-menu.component';

/**
 * Layout trang đọc blog, tìm kiếm, trang tĩnh, hồ sơ, 404/403 (docs/phase-4-frontend.md mục 3.6).
 * Chuyển từ `html/_templates/public.html`: header theo trạng thái phiên, thanh tìm kiếm mobile,
 * footer, offcanvas menu mobile.
 *
 * Màn hình con tự dựng phần thân: `.site-body` > `main.site-body__main` (+ `aside.site-body__aside`),
 * hoặc `main.not-found`.
 */
@Component({
  selector: 'app-public-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgbCollapse,
    TranslatePipe,
    LanguageSwitcherComponent,
    ThemeToggleComponent,
    UserMenuComponent,
  ],
  templateUrl: './public-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicLayoutComponent {
  protected readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService);
  protected readonly staticPages = inject(StaticPagesService);
  private readonly router = inject(Router);
  private readonly offcanvas = inject(NgbOffcanvas);

  /** Thanh tìm kiếm toàn chiều rộng dưới md, mở bằng nút 🔍 */
  protected readonly searchOpen = signal(false);
  protected readonly year = new Date().getFullYear();

  /** "Đăng nhập", "Bắt đầu" trên header: đăng nhập xong quay lại trang đang đọc */
  protected readonly returnParams = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => returnUrlParams(this.router.url)),
    ),
    { initialValue: returnUrlParams(this.router.url) },
  );

  constructor() {
    toObservable(this.language.current)
      .pipe(
        switchMap(() => this.staticPages.refresh()),
        takeUntilDestroyed(),
      )
      .subscribe();

    // Chuyển trang khi menu mobile đang mở (nút Back của trình duyệt) thì đóng menu
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.offcanvas.hasOpenOffcanvas()) this.offcanvas.dismiss();
      });
  }

  protected openMenu(content: TemplateRef<unknown>): void {
    this.offcanvas.open(content, {
      position: 'start',
      panelClass: 'public-offcanvas',
      ariaLabelledBy: 'publicMenuLabel',
    });
  }

  protected toggleSearch(): void {
    this.searchOpen.update((open) => !open);
  }

  /** Ô tìm trên header chuyển tới `/search?q=`; kiểm tra độ dài từ khóa do màn tìm kiếm làm (UC19). */
  protected search(event: Event, query: string): void {
    event.preventDefault();
    this.searchOpen.set(false);
    void this.router.navigate(['/search'], {
      queryParams: { q: query.trim() },
    });
  }
}
