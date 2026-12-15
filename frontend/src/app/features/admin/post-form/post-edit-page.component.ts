import { formatDate } from '@angular/common';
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
  viewChild,
  viewChildren,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  NgbModal,
  NgbModalRef,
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
  concatMap,
  finalize,
  from,
  map,
  of,
  startWith,
  switchMap,
  toArray,
} from 'rxjs';
import { ApiError, isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { LanguageService } from '../../../core/i18n/language.service';
import { DATE_FORMATS } from '../../../core/i18n/locale';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import { ThumbUploadComponent } from '../../../shared/components/thumb-upload/thumb-upload.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  FieldErrorComponent,
  InvalidDirective,
  controlVersion,
  revealErrors,
  setServerErrors,
  showsError,
} from '../../../shared/forms';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { ErrorPageComponent } from '../../errors/error-page.component';
import { CategoryOption, PostStatus } from '../posts/admin-posts.models';
import { AdminPostsService } from '../posts/admin-posts.service';
import {
  EditPostForm,
  FailedTranslation,
  POST_FORM_MESSAGES,
  PostEditNavigationState,
  TranslationForm,
  changedPostFields,
  changedTranslationFields,
  TranslationValue,
  editPostForm,
  fromTranslation,
  savedFields,
  toApiError,
  toTranslationFields,
  translationGroup,
} from './post-form.form';
import {
  AdminPostDetail,
  AdminPostTranslation,
  CreateTranslationBody,
  UpdatePostBody,
  UpdateTranslationBody,
} from './post-form.models';
import { PostFormService } from './post-form.service';
import {
  PostPreviewComponent,
  PreviewContent,
  PreviewTab,
} from './post-preview.component';
import { PostTranslationFormComponent } from './post-translation-form.component';

/** Trạng thái tải bài: mỗi lúc chỉ ở một trạng thái */
export type PostEditState =
  | { status: 'loading' }
  | { status: 'ready'; post: AdminPostDetail; form: EditPostForm }
  /** 404, hoặc `:id` không phải số: màn 404 tại chỗ, URL giữ nguyên */
  | { status: 'not-found' }
  /** Bài của người khác: màn 403 tại chỗ */
  | { status: 'forbidden' }
  /** Lỗi mạng, 5xx: errorInterceptor đã hiện toast, phần thân để trống */
  | { status: 'failed' };

/** Một tab ngôn ngữ của màn sửa bài */
export type EditTab =
  /** Bản dịch đã lưu (cả bản gốc). `disabledLanguage`: ngôn ngữ đã tắt, vẫn sửa và xóa được */
  | {
      kind: 'saved';
      code: string;
      translation: AdminPostTranslation;
      disabledLanguage: boolean;
    }
  /**
   * Bản dịch chưa lưu, lưu bằng `POST .../translations`: vừa bấm "Thêm bản dịch" (form điền sẵn từ bản gốc),
   * hoặc `restored`: bản dịch lưu lỗi ở màn tạo bài, mang nội dung người dùng đã viết sang
   */
  | { kind: 'new'; code: string; restored: boolean }
  /** Ngôn ngữ đang hoạt động chưa có bản dịch: empty-state với nút "Thêm bản dịch" */
  | { kind: 'missing'; code: string };

/** Một lần gọi API khi bấm Lưu */
type SavePart =
  /** `PATCH /admin/posts/:id`: danh mục, thumbnail */
  | { kind: 'shared'; body: UpdatePostBody }
  /** `PATCH /admin/posts/:id/translations/:code` */
  | { kind: 'update'; code: string; body: UpdateTranslationBody }
  /** `POST /admin/posts/:id/translations` */
  | { kind: 'create'; code: string; body: CreateTranslationBody };

/** Kết quả một phần: bài mới nhất (mọi route sửa đều trả cả bài) hoặc lỗi */
type SaveResult =
  | { part: SavePart; post: AdminPostDetail }
  | { part: SavePart; error: ApiError };

/** Thông báo trên đầu form (`.alert-inline`): key dịch + tham số */
export interface FormMessage {
  key: string;
  params?: Record<string, unknown>;
}

/** Chấm trạng thái trên tab. Lưu trữ dùng chấm xám rỗng như "chưa có" (phase 2 không có màu riêng) */
const STATUS_DOTS: Record<PostStatus, string> = {
  published: 'translation-tabs__dot--published',
  draft: 'translation-tabs__dot--draft',
  archived: 'translation-tabs__dot--none',
};

/**
 * Sửa bài `/admin/posts/:id/edit` (UC13, việc A5; docs/phase-4-frontend.md mục 4.3).
 * Chuyển từ `html/admin/post-edit.html`. Route khai báo trong app.routes.ts (ngoài admin-layout,
 * `roleGuard` blog_owner); màn tự bọc nội dung trong `<app-editor-layout>`.
 *
 * Tải `GET /admin/posts/:id` theo `id` của route; đổi sang bài khác trên cùng màn thì `switchMap` hủy
 * request cũ. Form dựng lại từ bài mỗi lần tải (`editPostForm`).
 *
 * Phần dùng chung: ngôn ngữ gốc chỉ đọc (không đổi được sau khi tạo), danh mục (tên theo ngôn ngữ
 * đang chọn, tải lại khi đổi ngôn ngữ), thumbnail dùng chung mọi ngôn ngữ.
 *
 * Tab ngôn ngữ (`tabs`): bản gốc, rồi mỗi ngôn ngữ đang hoạt động theo thứ tự của `GET /languages`
 * (đã có bản dịch, bản dịch mới, hoặc "· Chưa có"), cuối cùng là bản dịch ở ngôn ngữ đã tắt.
 * Đổi ngôn ngữ giao diện không tải lại bài, nội dung đang sửa giữ nguyên.
 *
 * Lưu (docs mục 4.3): một nút trên thanh trên. Gửi lần lượt phần dùng chung (nếu đổi), rồi từng tab có thay đổi
 * theo thứ tự tab; một phần lỗi không chặn phần sau. Lỗi theo ô gắn vào ô, lỗi khác hiện trên đầu form;
 * tab lỗi có chấm đỏ. Mọi route sửa trả cả bài: response cuối cùng thành bài đã lưu (slug, ngày đăng mới).
 *
 * Vào từ màn tạo bài mà có bản dịch lưu lỗi (router state `failedTranslations`, docs mục 4.3): mở lại các
 * bản đó thành tab "Bản dịch mới" với nội dung đã viết và lỗi của server, chấm đỏ, để sửa rồi bấm Lưu.
 * Chỉ đọc từ lần điều hướng đó (không từ `history.state`), nên tải lại trang không mở lại nội dung cũ.
 *
 * Còn thay đổi chưa lưu (`hasUnsavedChanges`): rời màn trong app thì hỏi lại (`postEditLeaveGuard`), đóng / tải lại
 * tab trình duyệt thì hiện cảnh báo của trình duyệt (`beforeunload`). Bản dịch so với giá trị form lúc tải hoặc
 * lúc lưu thành công gần nhất (`saved`), không so với response.
 */
@Component({
  selector: 'app-post-edit-page',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    EditorLayoutComponent,
    ErrorPageComponent,
    FieldErrorComponent,
    InvalidDirective,
    ThumbUploadComponent,
    SubmitButtonComponent,
    LocalDatePipe,
    RouterLink,
    NgbNav,
    NgbNavItem,
    NgbNavLinkBase,
    NgbNavLinkButton,
    NgbNavContent,
    NgbNavOutlet,
    PostTranslationFormComponent,
  ],
  templateUrl: './post-edit-page.component.html',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditPageComponent {
  private readonly postForm = inject(PostFormService);
  private readonly postsService = inject(AdminPostsService);
  private readonly language = inject(LanguageService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly modals = inject(NgbModal);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  protected readonly messages = POST_FORM_MESSAGES;

  /** `:id` của route (withComponentInputBinding) */
  readonly id = input.required<string>();

  readonly state = signal<PostEditState>({ status: 'loading' });
  /** Ngôn ngữ vừa bấm "Thêm bản dịch" hoặc lấy lại từ màn tạo bài, chưa lưu */
  private readonly added = signal<readonly string[]>([]);
  /** Trong `added`: bản dịch lưu lỗi ở màn tạo bài (không phải điền sẵn từ bản gốc) */
  private readonly restored = signal<ReadonlySet<string>>(new Set());
  /** Bản dịch lưu lỗi ở màn tạo bài, đọc từ lần điều hướng vào màn; dùng một lần khi bài tải xong */
  private pendingFailed: FailedTranslation[] =
    (
      this.router.currentNavigation()?.extras.state as
        PostEditNavigationState | undefined
    )?.failedTranslations ?? [];
  /**
   * Giá trị form của từng bản dịch đã lưu, lúc tải bài hoặc lúc lưu thành công gần nhất: mốc so sánh khi lưu
   * và khi hỏi "còn thay đổi chưa lưu" (xem `savedFields`)
   */
  private readonly saved = new Map<string, TranslationValue>();
  private preview: NgbModalRef | null = null;
  /** Nhóm ô của bản dịch vừa xóa, cho lần kiểm tra cuối của pane trước khi hủy (xem `groupOf`) */
  private readonly removedGroups = new Map<string, TranslationForm>();
  /** Mã ngôn ngữ của tab đang mở */
  protected readonly activeTab = signal('');

  protected readonly tabs = computed<EditTab[]>(() => {
    const current = this.state();
    if (current.status !== 'ready') return [];
    const { post } = current;
    // Chưa tải được danh sách ngôn ngữ (lỗi mạng): chỉ hiện bản dịch đã có, không coi là đã tắt
    const active = this.language.languages().map((lang) => lang.code);
    const known = active.length > 0;
    const saved = (translation: AdminPostTranslation): EditTab => ({
      kind: 'saved',
      code: translation.code,
      translation,
      disabledLanguage: known && !active.includes(translation.code),
    });
    const byCode = new Map(post.translations.map((t) => [t.code, t]));
    const original = byCode.get(post.languageCode) ?? post.translations[0];
    const tabs: EditTab[] = [saved(original)];
    for (const code of active) {
      if (code === original.code) continue;
      const translation = byCode.get(code);
      if (translation) tabs.push(saved(translation));
      else if (this.added().includes(code)) {
        tabs.push({ kind: 'new', code, restored: this.restored().has(code) });
      } else tabs.push({ kind: 'missing', code });
    }
    for (const translation of post.translations) {
      if (translation !== original && !active.includes(translation.code)) {
        tabs.push(saved(translation));
      }
    }
    return tabs;
  });

  /** Đang gửi (phần dùng chung lẫn các bản dịch) */
  protected readonly saving = signal(false);
  /** Thông báo lỗi trên đầu form */
  protected readonly formError = signal<FormMessage | null>(null);
  /** Tab lưu lỗi mà lỗi không gắn được vào ô (trùng, lỗi mạng): giữ chấm đỏ tới lần lưu sau */
  private readonly failedTabs = signal<ReadonlySet<string>>(new Set());

  private readonly thumb = viewChild(ThumbUploadComponent);
  private readonly translationForms = viewChildren(
    PostTranslationFormComponent,
  );
  /** Còn ảnh đang tải (thumbnail hoặc ảnh trong editor của một tab): lưu lúc này thì bài thiếu ảnh đó */
  protected readonly uploading = computed(
    () =>
      !!this.thumb()?.uploading() ||
      this.translationForms().some((form) => form.uploading()),
  );

  /** Đổi mỗi khi giá trị, trạng thái, touched của form đổi (kể cả lỗi server) */
  private readonly formChanged = controlVersion(() => {
    const current = this.state();
    return current.status === 'ready' ? current.form : null;
  });
  /** Tab có ô đang báo lỗi hoặc lưu lỗi: chấm đỏ + "(có lỗi)" cho trình đọc màn hình */
  protected readonly errorTabs = computed(() => {
    this.formChanged();
    const current = this.state();
    if (current.status !== 'ready') return new Set<string>();
    const failed = this.failedTabs();
    return new Set(
      this.tabs()
        .filter(
          (tab) =>
            failed.has(tab.code) ||
            (tab.kind !== 'missing' &&
              showsError(this.groupOf(current.form, tab.code))),
        )
        .map((tab) => tab.code),
    );
  });

  /**
   * "Đã lưu lúc ..." trên thanh trên: lần sửa gần nhất của bài hoặc một bản dịch (theo giờ máy).
   * Trong ngày thì chỉ hiện giờ như phase 2, ngày khác thì kèm ngày.
   */
  protected readonly savedAt = computed(() => {
    const current = this.state();
    if (current.status !== 'ready') return null;
    const { post } = current;
    const latest = [
      post.updatedAt,
      ...post.translations.map((t) => t.updatedAt),
    ]
      .map((iso) => new Date(iso))
      .reduce((a, b) => (b > a ? b : a));
    const locale = this.language.uiLang();
    const today = latest.toDateString() === new Date().toDateString();
    return formatDate(
      latest,
      today ? 'HH:mm' : DATE_FORMATS[locale].datetime,
      locale,
    );
  });

  /** Danh mục, tên theo ngôn ngữ đang chọn: tải lại khi đổi ngôn ngữ */
  protected readonly categories = toSignal(
    toObservable(this.language.current).pipe(
      switchMap(() => this.postsService.categories()),
    ),
    { initialValue: [] as CategoryOption[] },
  );

  constructor() {
    toObservable(this.id)
      .pipe(
        switchMap((id) => this.load(id)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.preview?.dismiss();
        this.state.set(state);
        this.formError.set(null);
        this.failedTabs.set(new Set());
        if (state.status === 'ready') {
          this.saved.clear();
          for (const [code, value] of Object.entries(
            state.form.getRawValue().translations,
          )) {
            this.saved.set(code, value);
          }
          this.added.set([]);
          this.restored.set(new Set());
          this.activeTab.set(state.post.languageCode);
          if (this.pendingFailed.length) {
            this.restoreFailed(state.post, state.form, this.pendingFailed);
            this.pendingFailed = [];
          }
        }
      });

    // Rời màn khi hộp xem trước đang mở (nút Back của trình duyệt): đóng hộp theo
    this.destroyRef.onDestroy(() => this.preview?.dismiss());
  }

  protected groupOf(form: EditPostForm, code: string): TranslationForm {
    // Tab vừa mất (xóa bản dịch ở ngôn ngữ đã tắt): ngbNavOutlet còn kiểm tra pane của nó một lần trước khi hủy
    return (form.controls.translations.controls[code] ??
      this.removedGroups.get(code))!;
  }

  protected dotClass(tab: EditTab): string {
    if (this.errorTabs().has(tab.code)) return 'translation-tabs__dot--error';
    if (tab.kind === 'missing') return 'translation-tabs__dot--none';
    if (tab.kind === 'new') return 'translation-tabs__dot--draft';
    return STATUS_DOTS[tab.translation.status];
  }

  /**
   * "Thêm bản dịch": thêm form điền sẵn tiêu đề, tóm tắt, nội dung đang có ở tab bản gốc (cả phần chưa lưu),
   * trạng thái Nháp. Bấm Lưu mới tạo bản dịch.
   */
  protected addTranslation(code: string): void {
    const current = this.state();
    if (current.status !== 'ready') return;
    const { translations } = current.form.controls;
    const { title, excerpt, content } =
      translations.controls[current.post.languageCode].getRawValue();
    translations.addControl(
      code,
      translationGroup({ title, excerpt, content, status: 'draft' }),
    );
    this.added.update((codes) => [...codes, code]);
  }

  /**
   * Mở lại bản dịch lưu lỗi ở màn tạo bài thành tab "Bản dịch mới": nội dung đã viết, lỗi theo ô của server
   * (đã chạm nên hiện ngay), chấm đỏ; thông báo `translations_failed` trên đầu form, mở tab lỗi đầu tiên.
   * Bỏ qua ngôn ngữ đã có bản dịch hoặc không còn hoạt động (không có tab "Bản dịch mới" cho ngôn ngữ đó).
   */
  private restoreFailed(
    post: AdminPostDetail,
    form: EditPostForm,
    failed: FailedTranslation[],
  ): void {
    const active = this.language.languages().map((lang) => lang.code);
    const saved = new Set(post.translations.map((t) => t.code));
    const restorable = failed.filter(
      (f) =>
        f.languageCode !== post.languageCode &&
        !saved.has(f.languageCode) &&
        active.includes(f.languageCode),
    );
    if (!restorable.length) return;

    const failedTabs = new Set<string>();
    const withErrors: { group: TranslationForm; error: ApiError }[] = [];
    for (const translation of restorable) {
      const code = translation.languageCode;
      const group = translationGroup(translation.value);
      form.controls.translations.addControl(code, group);
      const error: ApiError = {
        status: 400,
        code: translation.code,
        message: '',
        errors: translation.errors,
      };
      withErrors.push({ group, error });
      // Lỗi không gắn được vào ô (mạng, 5xx, ngôn ngữ vừa tắt...): chấm đỏ cho tab
      if (!error.errors.some((e) => group.get(e.field))) failedTabs.add(code);
    }
    // Gắn lỗi sau khi tab mới render: formControlName chạy lại validator lúc gắn vào ô, xóa lỗi đặt trước đó
    afterNextRender(
      () => {
        for (const { group, error } of withErrors) {
          setServerErrors(group, error);
        }
      },
      { injector: this.injector },
    );
    const codes = restorable.map((f) => f.languageCode);
    this.added.set(codes);
    this.restored.set(new Set(codes));
    this.failedTabs.set(failedTabs);
    this.formError.set({
      key: 'admin.post_form.translations_failed',
      params: { count: restorable.length },
    });
    const first = this.tabs().find((tab) => codes.includes(tab.code));
    if (first) this.activeTab.set(first.code);
  }

  /**
   * "Xem trên blog" mở `/posts/:slug` ở tab mới. `GET /posts/:slug` tìm slug theo ngôn ngữ đang chọn
   * (lưu trong localStorage, tab mới đọc lại), nên chuyển sang ngôn ngữ của bản dịch trước khi trình duyệt
   * mở tab: `use()` ghi localStorage ngay khi gọi. Màn này cũng đổi ngôn ngữ giao diện theo.
   */
  protected viewOnBlog(code: string): void {
    if (code !== this.language.current()) void this.language.use(code);
  }

  /**
   * Tên ngôn ngữ đang hoạt động. Ngôn ngữ đã tắt không có trong `GET /languages` nên hiện mã viết hoa
   * (bài vẫn giữ bản dịch ở ngôn ngữ đó, docs mục 4.3).
   */
  protected languageName(code: string): string {
    return (
      this.language.languages().find((lang) => lang.code === code)?.name ??
      code.toUpperCase()
    );
  }

  protected submit(formElement: HTMLFormElement): void {
    const current = this.state();
    if (current.status !== 'ready' || this.saving() || this.uploading()) {
      return;
    }
    const { form, post } = current;
    this.formError.set(null);
    this.failedTabs.set(new Set());
    if (form.invalid) {
      this.showErrors(form, formElement);
      return;
    }

    const value = form.getRawValue();
    const parts = this.changedParts(value, post);
    if (!parts.length) {
      // Không có gì thay đổi: mọi thứ đã lưu, không gọi API
      this.toast.success('admin.post_form.save_success');
      return;
    }
    this.saving.set(true);
    from(parts)
      .pipe(
        concatMap((part) =>
          this.send(post.id, part).pipe(
            map((saved): SaveResult => ({ part, post: saved })),
            catchError((err: unknown) =>
              of<SaveResult>({ part, error: toApiError(err) }),
            ),
          ),
        ),
        toArray(),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((results) =>
        this.afterSave(form, formElement, results, value),
      );
  }

  /** Các phần cần gửi, theo thứ tự: phần dùng chung, rồi các tab theo thứ tự trên thanh tab */
  private changedParts(
    value: ReturnType<EditPostForm['getRawValue']>,
    post: AdminPostDetail,
  ): SavePart[] {
    const parts: SavePart[] = [];
    const shared = changedPostFields(value, post);
    if (shared) parts.push({ kind: 'shared', body: shared });
    for (const tab of this.tabs()) {
      if (tab.kind === 'missing') continue;
      const translation = value.translations[tab.code];
      if (tab.kind === 'new') {
        parts.push({
          kind: 'create',
          code: tab.code,
          body: { languageCode: tab.code, ...toTranslationFields(translation) },
        });
        continue;
      }
      const saved = this.saved.get(tab.code);
      const body = changedTranslationFields(
        translation,
        saved ? savedFields(saved) : tab.translation,
      );
      if (body) parts.push({ kind: 'update', code: tab.code, body });
    }
    return parts;
  }

  private send(postId: number, part: SavePart): Observable<AdminPostDetail> {
    switch (part.kind) {
      case 'shared':
        return this.postForm.update(postId, part.body);
      case 'update':
        return this.postForm.updateTranslation(postId, part.code, part.body);
      case 'create':
        return this.postForm.addTranslation(postId, part.body);
    }
  }

  private afterSave(
    form: EditPostForm,
    formElement: HTMLFormElement,
    results: SaveResult[],
    sent: ReturnType<EditPostForm['getRawValue']>,
  ): void {
    const current = this.state();
    // Đã chuyển sang bài khác trong lúc lưu
    if (current.status !== 'ready' || current.form !== form) return;

    // Các phần gửi lần lượt: response thành công cuối cùng đã gồm mọi phần lưu được trước đó
    const latest = results.reduce<AdminPostDetail | null>(
      (last, result) => ('post' in result ? result.post : last),
      null,
    );
    if (latest) {
      // Bản dịch vừa được thêm ở nơi khác (có trong response mà form chưa có): thêm nhóm ô để tab sửa được
      for (const translation of latest.translations) {
        if (!form.controls.translations.contains(translation.code)) {
          const group = translationGroup(fromTranslation(translation));
          form.controls.translations.addControl(translation.code, group);
          this.saved.set(translation.code, group.getRawValue());
        }
      }
      // Mốc so sánh mới của các bản vừa lưu được: đúng giá trị đã gửi
      for (const result of results) {
        if ('post' in result && result.part.kind !== 'shared') {
          const code = result.part.code;
          this.saved.set(code, sent.translations[code]);
        }
      }
      this.state.set({ status: 'ready', post: latest, form });
      const savedCodes = new Set(latest.translations.map((t) => t.code));
      this.added.update((codes) => codes.filter((c) => !savedCodes.has(c)));
    }

    const failures = results.filter(
      (result): result is Extract<SaveResult, { error: ApiError }> =>
        'error' in result,
    );
    if (!failures.length) {
      this.toast.success('admin.post_form.save_success');
      return;
    }
    this.reportFailures(form, formElement, failures);
  }

  private reportFailures(
    form: EditPostForm,
    formElement: HTMLFormElement,
    failures: { part: SavePart; error: ApiError }[],
  ): void {
    const failedTabs = new Set<string>();
    const messages: FormMessage[] = [];
    let fieldErrors = false;
    let sharedFieldErrors = false;

    for (const { part, error } of failures) {
      const code = part.kind === 'shared' ? null : part.code;
      // Lỗi mạng, 5xx: errorInterceptor đã hiện toast
      if (error.status === 0 || error.status >= 500) {
        if (code) failedTabs.add(code);
        continue;
      }
      if (error.code === 'VALIDATION_ERROR' && error.errors.length) {
        const target = code ? form.controls.translations.controls[code] : form;
        const { matched, unmatched } = setServerErrors(target, error);
        if (matched.length) {
          fieldErrors = true;
          if (!code) sharedFieldErrors = true;
        }
        if (!unmatched.length) continue;
      }
      if (code) failedTabs.add(code);
      messages.push(this.failureMessage(part, error));
    }

    this.failedTabs.set(failedTabs);
    const firstTab = this.tabs().find(
      (tab) =>
        failedTabs.has(tab.code) ||
        (tab.kind !== 'missing' && this.groupOf(form, tab.code).invalid),
    );
    this.formError.set(
      messages[0] ??
        (fieldErrors
          ? {
              key:
                !sharedFieldErrors && firstTab
                  ? 'admin.post_form.save_error_tab'
                  : 'admin.post_form.save_error',
            }
          : null),
    );
    // Phần dùng chung đứng trên thanh tab: có lỗi ở đó thì giữ tab đang mở
    if (!sharedFieldErrors && firstTab) this.activeTab.set(firstTab.code);
    if (fieldErrors) {
      afterNextRender(() => revealErrors(form, formElement), {
        injector: this.injector,
      });
    }
  }

  /** Câu lỗi không gắn được vào ô nào */
  private failureMessage(part: SavePart, error: ApiError): FormMessage {
    if (part.kind === 'create') {
      const params = { language: this.languageName(part.code) };
      // Bản dịch ngôn ngữ này vừa được thêm ở nơi khác
      if (error.code === 'CONFLICT') {
        return { key: 'admin.post_form.translation_exists', params };
      }
      // Ngôn ngữ vừa bị tắt (lỗi của field languageCode)
      if (error.errors.some((e) => e.field === 'languageCode')) {
        return { key: 'admin.post_form.language_unavailable', params };
      }
    }
    return { key: errorKey(error.code) };
  }

  /**
   * Lỗi kiểm tra trước khi gửi: thông báo trên đầu form, mở tab có ô lỗi đầu tiên (phần dùng chung đứng
   * trước các tab), rồi đặt focus vào ô đó sau khi tab hiện ra.
   */
  private showErrors(form: EditPostForm, formElement: HTMLFormElement): void {
    const sharedInvalid =
      form.controls.categoryId.invalid || form.controls.thumbnail.invalid;
    const invalidTab = this.tabs().find(
      (tab) => tab.kind !== 'missing' && this.groupOf(form, tab.code).invalid,
    );
    this.formError.set({
      key:
        !sharedInvalid && invalidTab
          ? 'admin.post_form.save_error_tab'
          : 'admin.post_form.save_error',
    });
    form.markAllAsTouched();
    if (!sharedInvalid && invalidTab) this.activeTab.set(invalidTab.code);
    afterNextRender(() => revealErrors(form, formElement), {
      injector: this.injector,
    });
  }

  /**
   * "Xóa bản dịch" (không có ở bản gốc): hỏi lại bằng confirm-dialog, xóa bằng `DELETE .../translations/:code`.
   * Lỗi 4xx hiện trong hộp. Xóa xong thì bỏ bản dịch khỏi bài và form: ngôn ngữ đang hoạt động trở về tab
   * "· Chưa có" (giữ tab đang mở), ngôn ngữ đã tắt thì mất tab, mở lại tab gốc.
   */
  protected async removeTranslation(tab: EditTab): Promise<void> {
    const current = this.state();
    if (current.status !== 'ready' || tab.kind !== 'saved') return;
    if (tab.translation.isOriginal || this.saving()) return;
    const { post } = current;
    const params = { language: this.languageName(tab.code) };
    const deleted = await this.confirm.open({
      title: 'admin.post_form.delete_translation_confirm',
      message: 'admin.post_form.delete_translation_warning',
      params,
      subject: tab.translation.title,
      confirmText: 'admin.post_form.delete_translation',
      action: () => this.postForm.removeTranslation(post.id, tab.code),
    });
    const latest = this.state();
    // Hủy, hoặc đã chuyển sang bài khác trong lúc hộp còn mở
    if (!deleted || latest.status !== 'ready' || latest.post.id !== post.id) {
      return;
    }

    const { translations } = latest.form.controls;
    this.removedGroups.set(tab.code, translations.controls[tab.code]);
    translations.removeControl(tab.code);
    this.saved.delete(tab.code);
    this.state.set({
      ...latest,
      post: {
        ...latest.post,
        translations: latest.post.translations.filter(
          (t) => t.code !== tab.code,
        ),
      },
    });
    this.failedTabs.update(
      (codes) => new Set([...codes].filter((code) => code !== tab.code)),
    );
    if (!this.tabs().some((t) => t.code === this.activeTab())) {
      this.activeTab.set(latest.post.languageCode);
    }
    this.toast.success('admin.post_form.translation_deleted', params);
  }

  /**
   * Còn thay đổi chưa lưu: danh mục / thumbnail khác bài đã lưu, có tab "Bản dịch mới", hoặc một bản dịch
   * khác mốc so sánh. Chưa tải xong bài thì không có gì để mất.
   */
  hasUnsavedChanges(): boolean {
    const current = this.state();
    if (current.status !== 'ready') return false;
    const value = current.form.getRawValue();
    if (changedPostFields(value, current.post)) return true;
    return this.tabs().some((tab) => {
      if (tab.kind === 'missing') return false;
      if (tab.kind === 'new') return true;
      const saved = this.saved.get(tab.code);
      return (
        !!saved &&
        !!changedTranslationFields(
          value.translations[tab.code],
          savedFields(saved),
        )
      );
    });
  }

  /** `postEditLeaveGuard`: rời màn khi còn thay đổi chưa lưu thì hỏi lại */
  confirmLeave(): boolean | Promise<boolean> {
    if (!this.hasUnsavedChanges()) return true;
    return this.confirm.open({
      title: 'admin.post_form.leave_title',
      message: 'admin.post_form.leave_warning',
      confirmText: 'admin.post_form.leave_confirm',
    });
  }

  /** Đóng / tải lại tab trình duyệt khi còn thay đổi chưa lưu: trình duyệt hiện hộp hỏi của nó (không đổi chữ được) */
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  /** Lựa chọn của ô "Ngôn ngữ xem trước": các tab có nội dung (bỏ tab "· Chưa có") */
  private readonly previewTabs = computed<PreviewTab[]>(() => {
    const current = this.state();
    if (current.status !== 'ready') return [];
    return this.tabs()
      .filter((tab) => tab.kind !== 'missing')
      .map((tab) => ({
        id: tab.code,
        code: tab.code,
        name: this.languageName(tab.code),
        role:
          tab.code === current.post.languageCode ? 'original' : 'translation',
      }));
  });

  /**
   * Mở hộp xem trước (docs mục 4.3, dùng chung với màn tạo bài): tab đang mở là ngôn ngữ xem trước;
   * đang ở tab "· Chưa có" thì xem bản gốc.
   */
  protected openPreview(): void {
    const current = this.state();
    if (current.status !== 'ready') return;
    if (!this.previewTabs().some((tab) => tab.id === this.activeTab())) {
      this.activeTab.set(current.post.languageCode);
    }
    const ref = this.modals.open(PostPreviewComponent, {
      fullscreen: true,
      windowClass: 'post-preview',
      ariaLabelledBy: 'postPreviewTitle',
    });
    (ref.componentInstance as PostPreviewComponent).source.set({
      tabs: this.previewTabs,
      activeTab: this.activeTab,
      read: (tabId) => this.previewContent(current.form, tabId),
    });
    this.preview = ref;
    const clear = () => (this.preview = null);
    ref.result.then(clear, clear);
  }

  private previewContent(form: EditPostForm, code: string): PreviewContent {
    const { categoryId, thumbnail, translations } = form.getRawValue();
    const { title, excerpt, content, status } =
      translations[code] ?? translations[this.previewTabs()[0].code];
    return {
      title,
      excerpt,
      content,
      status,
      categoryName:
        this.categories().find((category) => category.id === categoryId)
          ?.name ?? null,
      thumbnail,
    };
  }

  /** Gọi API một lần cho mỗi id. Lỗi bắt trong luồng con để đổi id sau đó vẫn tải được */
  private load(id: string): Observable<PostEditState> {
    const postId = Number(id);
    if (!Number.isInteger(postId) || postId <= 0) {
      return of({ status: 'not-found' });
    }
    return this.postForm.get(postId).pipe(
      map((post): PostEditState => ({
        status: 'ready',
        post,
        form: editPostForm(post),
      })),
      catchError((err: unknown) => {
        const status = isApiError(err) ? err.status : 0;
        return of<PostEditState>(
          status === 404
            ? { status: 'not-found' }
            : status === 403
              ? { status: 'forbidden' }
              : { status: 'failed' },
        );
      }),
      startWith<PostEditState>({ status: 'loading' }),
    );
  }
}
