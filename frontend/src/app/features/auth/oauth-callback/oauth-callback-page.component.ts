import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError, ApiErrorCode } from '../../../core/api';
import { AuthService } from '../../../core/auth/auth.service';
import {
  returnUrlParams,
  takeOauthReturnUrl,
} from '../../../core/auth/return-url';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { OAUTH_ERRORS } from '../login/login-page.component';

/**
 * Mã lỗi gửi sang `/login?oauthError=`. Mã lạ (người dùng tự gõ, lỗi mạng, 5xx) thành `OAUTH_FAILED`:
 * vẫn có một câu báo đăng nhập không thành công thay vì im lặng.
 */
export function oauthErrorCode(code: string | undefined | null): ApiErrorCode {
  return code && (OAUTH_ERRORS as readonly string[]).includes(code)
    ? (code as ApiErrorCode)
    : 'OAUTH_FAILED';
}

/**
 * Màn nhận kết quả OAuth `/oauth/callback` (UC20), không có HTML ở phase 2: `auth-card` + spinner.
 * Backend chuyển về đây sau Google / GitHub:
 * - `?code=`: mã dùng một lần (60 giây), đổi lấy phiên qua `POST /auth/oauth/exchange` rồi về trang
 *   trước khi đăng nhập (`takeOauthReturnUrl`, không có thì `/`).
 * - `?error=<code>`, hoặc đổi mã lỗi: về `/login?oauthError=<code>` (giữ `returnUrl`), màn đăng nhập hiện `error.<code>`.
 * Luôn chuyển trang bằng `replaceUrl` để mã không nằm lại trong lịch sử trình duyệt.
 */
@Component({
  selector: 'app-oauth-callback-page',
  imports: [TranslatePipe],
  template: `
    <div class="auth-card text-center" role="status" aria-live="polite">
      <div class="spinner-border text-secondary mb-3" aria-hidden="true"></div>
      <p class="auth-card__lead mb-0">
        {{ 'auth.logging_in' | translate }}
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OauthCallbackPageComponent implements OnInit {
  readonly code = input<string>();
  readonly error = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private returnUrl = '/';

  ngOnInit(): void {
    this.returnUrl = takeOauthReturnUrl();
    const code = this.code()?.trim();
    if (this.error() || !code) {
      this.failWith(oauthErrorCode(this.error()));
      return;
    }
    this.auth
      .exchangeOauthCode(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.success('auth.login_success');
          void this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
        },
        error: (err: ApiError) => this.failWith(oauthErrorCode(err.code)),
      });
  }

  private failWith(code: ApiErrorCode): void {
    void this.router.navigate(['/login'], {
      queryParams: { oauthError: code, ...returnUrlParams(this.returnUrl) },
      replaceUrl: true,
    });
  }
}
