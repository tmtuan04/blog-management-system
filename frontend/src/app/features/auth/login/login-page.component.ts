import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ApiError, ApiErrorCode } from '../../../core/api';
import { AuthService } from '../../../core/auth/auth.service';
import {
  rememberOauthReturnUrl,
  returnUrlParams,
  safeReturnUrl,
} from '../../../core/auth/return-url';
import { errorKey } from '../../../core/i18n/error-key';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
  setServerErrors,
} from '../../../shared/forms';
import { environment } from '../../../../environments/environment';

/** Thông báo trên form (`.alert-inline` của phase 2) */
export interface LoginNotice {
  key: string;
  /** Class Bootstrap Icons như phase 2 */
  icon: string;
  success?: boolean;
}

/** `?sessionError=` do AuthService.endSession gắn khi hết phiên giữa chừng (docs mục 3.2) */
const SESSION_ERRORS: readonly ApiErrorCode[] = [
  'TOKEN_EXPIRED',
  'UNAUTHORIZED',
  'ACCOUNT_LOCKED',
];
/** `?oauthError=` do /oauth/callback (A6) chuyển về, theo lỗi backend gắn khi chuyển hướng OAuth (UC20) */
export const OAUTH_ERRORS: readonly ApiErrorCode[] = [
  'OAUTH_NO_EMAIL',
  'OAUTH_FAILED',
  'OAUTH_CODE_INVALID',
  'ACCOUNT_LOCKED',
];

const ICON_ERROR = 'bi-exclamation-circle';
const ICON_LOCKED = 'bi-lock';

/** Thông báo theo tham số trên URL. Mã lạ thì bỏ qua: không hiện key dịch người khác tự gõ vào URL. */
export function noticeFromQuery(query: {
  sessionError?: string;
  oauthError?: string;
  registered?: string;
}): LoginNotice | null {
  const pick = (code: string | undefined, allowed: readonly ApiErrorCode[]) =>
    code && (allowed as readonly string[]).includes(code)
      ? (code as ApiErrorCode)
      : null;
  const code =
    pick(query.sessionError, SESSION_ERRORS) ??
    pick(query.oauthError, OAUTH_ERRORS);
  if (code) {
    return {
      key: errorKey(code),
      icon: code === 'ACCOUNT_LOCKED' ? ICON_LOCKED : ICON_ERROR,
    };
  }
  if (query.registered === '1') {
    return {
      key: 'auth.register_success',
      icon: 'bi-check-circle',
      success: true,
    };
  }
  return null;
}

/**
 * Lỗi khi gửi form (UC02). `null`: không hiện gì trên form (lỗi mạng, 5xx đã có toast; lỗi field đã ở dưới ô).
 * Sai email hay mật khẩu dùng một câu chung, không cho biết sai phần nào.
 */
export function noticeFromError(err: ApiError): LoginNotice | null {
  if (err.status === 0 || err.status >= 500) return null;
  switch (err.code) {
    case 'INVALID_CREDENTIALS':
      return { key: 'auth.error.invalid_credentials', icon: ICON_ERROR };
    case 'ACCOUNT_LOCKED':
      return { key: 'auth.error.account_locked', icon: ICON_LOCKED };
    case 'TOO_MANY_REQUESTS':
      return {
        key: 'auth.error.too_many_attempts',
        icon: 'bi-hourglass-split',
      };
    default:
      return { key: errorKey(err.code), icon: ICON_ERROR };
  }
}

/**
 * Màn đăng nhập `/login` (UC02; lỗi OAuth của UC20). **Màn mẫu form** của phase 4: màn có form khác
 * copy theo cách làm ở đây (docs/phase-4-frontend.md mục 4.2, `.claude/rules/frontend.md`).
 *
 * Tham số URL (vào thẳng input nhờ withComponentInputBinding):
 * - `returnUrl`: đăng nhập xong quay về đây (authGuard, roleGuard, hết phiên gắn sẵn)
 * - `registered=1`: vừa đăng ký xong (A6)
 * - `oauthError=<code>`: đăng nhập Google / GitHub lỗi (A6)
 * - `sessionError=<code>`: bị đăng xuất giữa chừng (hết phiên, bị khóa)
 */
@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './login-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPageComponent {
  readonly returnUrl = input<string>();
  readonly registered = input<string>();
  readonly oauthError = input<string>();
  readonly sessionError = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly oauthGoogle = `${environment.apiBase}/auth/google`;
  protected readonly oauthGithub = `${environment.apiBase}/auth/github`;

  /** Giữ `returnUrl` khi chuyển qua lại giữa đăng nhập và đăng ký */
  protected readonly returnParams = computed(() =>
    returnUrlParams(this.returnUrl()),
  );

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [AppValidators.required, AppValidators.email]],
    password: ['', AppValidators.required],
  });
  protected readonly loading = signal(false);

  /** `undefined`: chưa gửi lần nào, hiện thông báo theo URL. Đã gửi thì chỉ hiện kết quả lần gửi gần nhất */
  private readonly submitNotice = signal<LoginNotice | null | undefined>(
    undefined,
  );
  protected readonly notice = computed(() => {
    const submitted = this.submitNotice();
    if (submitted !== undefined) return submitted;
    return noticeFromQuery({
      sessionError: this.sessionError(),
      oauthError: this.oauthError(),
      registered: this.registered(),
    });
  });

  /** Bấm nút Google / GitHub: nhớ trang cần quay về, `/oauth/callback` đọc lại */
  protected rememberReturnUrl(): void {
    rememberOauthReturnUrl(this.returnUrl());
  }

  protected submit(formElement: HTMLFormElement): void {
    if (this.loading() || !revealErrors(this.form, formElement)) return;
    const { email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.submitNotice.set(null);

    this.auth
      .login({ email: email.trim(), password })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('auth.login_success');
          void this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
        },
        error: (err: ApiError) => {
          if (err.code === 'VALIDATION_ERROR' && err.errors.length) {
            const { unmatched } = setServerErrors(this.form, err);
            if (!unmatched.length) return;
          }
          this.submitNotice.set(noticeFromError(err));
        },
      });
  }
}
