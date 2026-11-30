import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

export type ErrorPageCode = 404 | 403;

const KEYS: Record<ErrorPageCode, { title: string; text: string }> = {
  404: { title: 'error.not_found_title', text: 'error.not_found_text' },
  403: { title: 'error.forbidden_title', text: 'error.forbidden_text' },
};

/**
 * Màn 404 / 403 (khối `.not-found` của `html/public/404.html`, docs/phase-4-frontend.md mục 3.3, 3.6).
 *
 * - Trên route: `**` (404) và `/403` (roleGuard hiện màn này, URL giữ nguyên), `code` lấy từ `data`.
 * - Tại chỗ, khi API trả 404/403 lúc mở màn có slug, key, id: `<app-error-page [code]="404" />` thay cho
 *   phần thân của màn, URL giữ nguyên. Màn đó tự đặt `<title>` bằng `PageTitle`.
 */
@Component({
  selector: 'app-error-page',
  imports: [RouterLink, TranslatePipe],
  template: `
    <main class="not-found">
      <p class="not-found__code" aria-hidden="true">{{ code() }}</p>
      <h1 class="not-found__title text-page-title">
        {{ keys().title | translate }}
      </h1>
      <p class="not-found__text">{{ keys().text | translate }}</p>
      <a class="btn btn-primary px-4" routerLink="/">{{
        'common.back_home' | translate
      }}</a>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorPageComponent {
  readonly code = input<ErrorPageCode>(404);

  protected readonly keys = computed(() => KEYS[this.code()]);
}
