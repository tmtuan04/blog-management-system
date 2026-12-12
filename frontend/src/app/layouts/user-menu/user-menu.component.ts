import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  NgbDropdown,
  NgbDropdownButtonItem,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../core/auth/auth.service';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { ToastService } from '../../shared/components/toast/toast.service';

/** Mục trong menu khác nhau theo thanh trên đặt menu (phase 2: `_templates/public.html`, `admin.html`, `post-create.html`) */
export type UserMenuVariant = 'public' | 'admin' | 'editor';

/**
 * Menu avatar của người đang đăng nhập: họ tên, email, Hồ sơ, mục theo khu vực, Đăng xuất (UC04).
 * Chỉ đặt khi đã đăng nhập; chưa đăng nhập thì không hiện gì.
 */
@Component({
  selector: 'app-user-menu',
  imports: [
    RouterLink,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    NgbDropdownButtonItem,
    TranslatePipe,
    AvatarComponent,
  ],
  templateUrl: './user-menu.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserMenuComponent {
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly variant = input<UserMenuVariant>('public');

  protected readonly loggingOut = signal(false);

  /**
   * Không hủy theo vòng đời component: request kết thúc thì AuthService xóa phiên và chuyển `/`,
   * lúc đó layout mới bị hủy. Hủy giữa chừng sẽ bỏ dở `POST /auth/logout`.
   */
  protected logout(): void {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.auth.logout().subscribe({
      complete: () => {
        this.loggingOut.set(false);
        this.toast.success('auth.logout_success');
      },
    });
  }
}
