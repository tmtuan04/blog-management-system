import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  NgbNav,
  NgbNavContent,
  NgbNavItem,
  NgbNavLinkBase,
  NgbNavLinkButton,
  NgbNavOutlet,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Observable,
  catchError,
  finalize,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { isApiError, isClientError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { RichTextEditorComponent } from '../../../shared/components/rich-text-editor/rich-text-editor.component';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  FieldErrorComponent,
  InvalidDirective,
  controlVersion,
  revealErrors,
  setServerErrors,
  showsError,
} from '../../../shared/forms';
import { ErrorPageComponent } from '../../errors/error-page.component';
import { AdminPage } from './admin-pages.models';
import { AdminPagesService } from './admin-pages.service';
import {
  PageEditForm,
  TITLE_MAX,
  pageEditForm,
  pageMessages,
  serverErrorKeys,
  toSavePage,
} from './page-edit.form';

export type PageEditState =
  | { status: 'loading' }
  | { status: 'ready'; page: AdminPage; form: PageEditForm }
  | { status: 'not-found' }
  | { status: 'failed' };

/**
 * Sửa trang tĩnh `/admin/pages/:key/edit` (UC18, B6), markup theo `html/admin/page-edit.html`.
 *
 * Mỗi ngôn ngữ đang hoạt động một tab (thứ tự của API, mặc định đứng đầu), nút Lưu gửi mọi tab trong một
 * `PUT`. Tab có ô lỗi có chấm đỏ; lưu lỗi thì mở tab lỗi đầu tiên và đặt focus vào ô lỗi.
 * Còn thay đổi chưa lưu thì hỏi lại khi rời màn, như màn sửa bài. Đổi ngôn ngữ giao diện không tải lại
 * trang, nội dung đang sửa giữ nguyên.
 */
@Component({
  selector: 'app-page-edit-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    NgbNav,
    NgbNavItem,
    NgbNavLinkBase,
    NgbNavLinkButton,
    NgbNavContent,
    NgbNavOutlet,
    ErrorPageComponent,
    FieldErrorComponent,
    InvalidDirective,
    RichTextEditorComponent,
    SubmitButtonComponent,
  ],
  templateUrl: './page-edit-page.component.html',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageEditPageComponent {
  private readonly service = inject(AdminPagesService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  protected readonly titleMax = TITLE_MAX;
  protected readonly messagesOf = pageMessages;

  /** Tham số route `:key` (withComponentInputBinding) */
  readonly key = input.required<string>();

  readonly state = signal<PageEditState>({ status: 'loading' });
  protected readonly saving = signal(false);
  /** Key dịch của thông báo trên đầu form */
  protected readonly formError = signal<string | null>(null);
  /** Mã ngôn ngữ của tab đang mở */
  protected readonly activeTab = signal('');
  /** Body của lần tải hoặc lưu thành công gần nhất, mốc để biết còn thay đổi chưa lưu */
  private savedBody = '';

  /** Tab của ngôn ngữ mặc định: tên trang trên tiêu đề và câu gợi ý ở các tab khác */
  protected readonly defaultTab = computed(() => {
    const current = this.state();
    return current.status === 'ready'
      ? current.page.translations.find((tab) => tab.isDefault)
      : undefined;
  });

  private readonly editors = viewChildren(RichTextEditorComponent);
  /** Còn ảnh đang tải lên: lưu lúc này thì nội dung thiếu ảnh đó */
  protected readonly uploading = computed(() =>
    this.editors().some((editor) => editor.uploading()),
  );

  private readonly formChanged = controlVersion(() => {
    const current = this.state();
    return current.status === 'ready' ? current.form : null;
  });
  /** Mã các tab có ô đang báo lỗi: chấm đỏ */
  protected readonly errorTabs = computed(() => {
    this.formChanged();
    const current = this.state();
    if (current.status !== 'ready') return new Set<string>();
    const groups = current.form.controls.translations.controls;
    return new Set(Object.keys(groups).filter((c) => showsError(groups[c])));
  });

  constructor() {
    toObservable(this.key)
      .pipe(
        switchMap((key) => this.load(key)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.state.set(state);
        this.formError.set(null);
        if (state.status === 'ready') {
          this.savedBody = JSON.stringify(toSavePage(state.form));
          this.activeTab.set(state.page.translations[0]?.code ?? '');
        }
      });
  }

  protected submit(formElement: HTMLFormElement): void {
    const current = this.state();
    if (current.status !== 'ready' || this.saving() || this.uploading()) {
      return;
    }
    const { form, page } = current;
    this.formError.set(null);
    if (form.invalid) {
      this.showErrors(form, formElement);
      return;
    }

    const body = toSavePage(form);
    this.saving.set(true);
    this.service
      .save(page.key, body)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) => {
          this.savedBody = JSON.stringify(body);
          // Giữ form đang mở: người dùng có thể đã gõ tiếp trong lúc chờ
          this.state.set({ status: 'ready', page: saved, form });
          this.toast.success('admin.page_edit.save_success', {
            page: this.defaultTab()?.title ?? saved.key,
          });
        },
        error: (err: unknown) => {
          // Lỗi mạng, 5xx: errorInterceptor đã hiện toast
          if (!isClientError(err)) return;
          const { matched, unmatched } = setServerErrors(form, err, {
            keys: serverErrorKeys(page, form),
          });
          if (matched.length) this.showErrors(form, formElement);
          if (unmatched.length || !matched.length) {
            this.formError.set(errorKey(err.code));
          }
        },
      });
  }

  /** Thông báo trên đầu form, mở tab lỗi đầu tiên rồi focus ô lỗi sau khi tab hiện ra */
  private showErrors(form: PageEditForm, formElement: HTMLFormElement): void {
    form.markAllAsTouched();
    this.formError.set('admin.page_edit.error_summary');
    const groups = form.controls.translations.controls;
    const first = Object.keys(groups).find((code) => groups[code].invalid);
    if (first) this.activeTab.set(first);
    afterNextRender(() => revealErrors(form, formElement), {
      injector: this.injector,
    });
  }

  hasUnsavedChanges(): boolean {
    const current = this.state();
    return (
      current.status === 'ready' &&
      JSON.stringify(toSavePage(current.form)) !== this.savedBody
    );
  }

  /** Guard `canDeactivate` của route */
  confirmLeave(): boolean | Promise<boolean> {
    if (!this.hasUnsavedChanges()) return true;
    return this.confirm.open({
      title: 'admin.post_form.leave_title',
      message: 'admin.page_edit.leave_warning',
      confirmText: 'admin.post_form.leave_confirm',
    });
  }

  /** Đóng, tải lại tab trình duyệt: trình duyệt hiện hộp hỏi của nó */
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  private load(key: string): Observable<PageEditState> {
    return this.service.get(key).pipe(
      map((page): PageEditState => ({
        status: 'ready',
        page,
        form: pageEditForm(page),
      })),
      catchError((err: unknown) => {
        if (isApiError(err) && err.status === 404) {
          return of<PageEditState>({ status: 'not-found' });
        }
        if (isClientError(err)) this.toast.error(errorKey(err.code));
        return of<PageEditState>({ status: 'failed' });
      }),
      startWith<PageEditState>({ status: 'loading' }),
    );
  }
}
