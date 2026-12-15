import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  Observable,
  catchError,
  combineLatest,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { isApiError, isClientError } from '../../core/api';
import { errorKey } from '../../core/i18n/error-key';
import { LanguageService } from '../../core/i18n/language.service';
import { PageTitle } from '../../core/i18n/page-title.service';
import { ToastService } from '../../shared/components/toast/toast.service';
import { ErrorPageComponent } from '../errors/error-page.component';
import { PublicPage } from './pages.models';
import { PagesService } from './pages.service';

export type StaticPageState =
  | { status: 'loading' }
  | { status: 'ready'; page: PublicPage }
  | { status: 'not-found' }
  | { status: 'failed' };

/**
 * Trang tĩnh `/pages/:key` (UC11, B6), markup theo `html/public/page.html`: một khung cho mọi trang.
 * Đổi ngôn ngữ thì tải lại. Trang đang ẩn hoặc key sai: màn 404 tại chỗ, giữ URL.
 * Không có dòng "Cập nhật <ngày>" của phase 2 vì `GET /pages/:key` không trả ngày cập nhật.
 */
@Component({
  selector: 'app-static-page',
  imports: [TranslatePipe, ErrorPageComponent],
  templateUrl: './static-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaticPageComponent {
  private readonly pages = inject(PagesService);
  private readonly language = inject(LanguageService);
  private readonly pageTitle = inject(PageTitle);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);

  /** Tham số route `:key` (withComponentInputBinding) */
  readonly key = input.required<string>();

  readonly state = signal<StaticPageState>({ status: 'loading' });

  constructor() {
    combineLatest([toObservable(this.key), toObservable(this.language.current)])
      .pipe(
        switchMap(([key]) => this.load(key)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.state.set(state);
        if (state.status === 'ready') {
          this.pageTitle.set(state.page.title);
        } else if (state.status === 'not-found') {
          this.pageTitle.set(this.translate.instant('error.not_found_title'));
        }
      });
  }

  private load(key: string): Observable<StaticPageState> {
    return this.pages.get(key).pipe(
      map((page): StaticPageState => ({ status: 'ready', page })),
      catchError((err: unknown) => {
        if (isApiError(err) && err.status === 404) {
          return of<StaticPageState>({ status: 'not-found' });
        }
        // Lỗi mạng, 5xx: errorInterceptor đã hiện toast
        if (isClientError(err)) this.toast.error(errorKey(err.code));
        return of<StaticPageState>({ status: 'failed' });
      }),
      startWith<StaticPageState>({ status: 'loading' }),
    );
  }
}
