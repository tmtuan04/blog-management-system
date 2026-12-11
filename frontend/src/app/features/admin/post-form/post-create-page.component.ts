import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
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
import { Router } from '@angular/router';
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
  filter,
  finalize,
  from,
  map,
  of,
  pairwise,
  startWith,
  switchMap,
  toArray,
} from 'rxjs';
import { ApiError, isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { LanguageService } from '../../../core/i18n/language.service';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';
import {
  MultiSelectComponent,
  MultiSelectOption,
} from '../../../shared/components/multi-select/multi-select.component';
import { ThumbUploadComponent } from '../../../shared/components/thumb-upload/thumb-upload.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import {
  FieldErrorComponent,
  InvalidDirective,
  controlVersion,
  revealErrors,
  setServerErrors,
  showsError,
} from '../../../shared/forms';
import { CategoryOption } from '../posts/admin-posts.models';
import { AdminPostsService } from '../posts/admin-posts.service';
import { CreateTranslationBody, AdminPostDetail } from './post-form.models';
import {
  CreatePostValue,
  FailedTranslation,
  POST_FORM_MESSAGES,
  PostEditNavigationState,
  TranslationForm,
  createPostErrorPath,
  createPostForm,
  toCreatePostBody,
  translationGroup,
  translationsToCreate,
} from './post-form.form';
import { PostFormService } from './post-form.service';
import {
  PostPreviewComponent,
  PreviewContent,
  PreviewTab,
} from './post-preview.component';
import { PostTranslationFormComponent } from './post-translation-form.component';

/** Một bản dịch lưu lỗi sau khi tạo bài */
interface TranslationFailure {
  body: CreateTranslationBody;
  error: ApiError;
}

/** Id tab của bản gốc: tab gốc giữ nguyên khi đổi ngôn ngữ gốc, chỉ đổi nhãn */
export const ORIGINAL_TAB = 'original';

/** Một tab ngôn ngữ: tab bản gốc (`id` = ORIGINAL_TAB) hoặc tab bản dịch (`id` = mã ngôn ngữ) */
export interface LanguageTab {
  id: string;
  code: string;
}

/**
 * Viết bài mới `/admin/posts/new` (UC13, việc A5; docs/phase-4-frontend.md mục 4.3).
 * Chuyển từ `html/admin/post-create.html`. Route khai báo trong app.routes.ts (ngoài admin-layout,
 * `roleGuard` blog_owner); màn tự bọc nội dung trong `<app-editor-layout>`.
 *
 * Phần dùng chung (ngôn ngữ gốc, ô "Bản dịch", danh mục, thumbnail) ở trên, tab ngôn ngữ ở dưới:
 * tab bản gốc luôn có, mỗi ngôn ngữ chọn ở ô "Bản dịch" thêm một tab (không bắt buộc nhập).
 *
 * - Ngôn ngữ gốc mặc định: ngôn ngữ đang chọn nếu đang hoạt động, không thì ngôn ngữ mặc định (docs mục 4.3).
 * - Đổi ngôn ngữ gốc: nội dung tab gốc giữ nguyên, chỉ đổi nhãn; ngôn ngữ mới bị bỏ khỏi ô "Bản dịch".
 *   Khác phase 2 (nội dung đi theo ngôn ngữ): thường đổi ngôn ngữ gốc là để sửa lựa chọn sai sau khi đã viết.
 * - Chọn một ngôn ngữ ở ô "Bản dịch" thì mở tab của nó ("Chọn tất cả" giữ tab đang mở). Bỏ chọn thì ẩn tab,
 *   nội dung đã nhập giữ lại để chọn lại vẫn còn; đang mở tab đó thì về tab gốc.
 *
 * Lưu (phase-3-backend.md mục 4.5, docs mục 4.3): `POST /admin/posts` (bài + bản gốc); lỗi thì chưa tạo gì,
 * gắn lỗi vào ô, chấm đỏ trên tab lỗi, mở tab lỗi đầu tiên. Thành công thì `POST /admin/posts/:id/translations`
 * lần lượt từng tab bản dịch đã nhập, rồi sang màn sửa bài; bản dịch lỗi mang theo nội dung qua router state
 * (`PostEditNavigationState`) và báo "Đã lưu bài, N bản dịch chưa lưu được". Khóa nút Lưu khi còn ảnh đang tải.
 *
 * Xem trước: nút ở thanh trên mở `PostPreviewComponent` với tab đang mở; đổi ngôn ngữ trong hộp thì tab đổi theo.
 */
@Component({
  selector: 'app-post-create-page',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NgbNav,
    NgbNavItem,
    NgbNavLinkBase,
    NgbNavLinkButton,
    NgbNavContent,
    NgbNavOutlet,
    EditorLayoutComponent,
    MultiSelectComponent,
    ThumbUploadComponent,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
    PostTranslationFormComponent,
  ],
  templateUrl: './post-create-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCreatePageComponent {
  private readonly language = inject(LanguageService);
  private readonly postsService = inject(AdminPostsService);
  private readonly postForm = inject(PostFormService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly modals = inject(NgbModal);

  protected readonly originalTab = ORIGINAL_TAB;
  protected readonly messages = POST_FORM_MESSAGES;
  protected readonly languages = this.language.languages;

  readonly form = createPostForm(this.initialLanguage());

  /** Ngôn ngữ gốc đang chọn */
  protected readonly originalCode = toSignal(
    this.form.controls.languageCode.valueChanges,
    { initialValue: this.form.controls.languageCode.value },
  );
  private readonly translationCodes = toSignal(
    this.form.controls.translationCodes.valueChanges,
    { initialValue: this.form.controls.translationCodes.value },
  );

  /** Lựa chọn của ô "Bản dịch": ngôn ngữ đang hoạt động trừ ngôn ngữ gốc */
  protected readonly translationOptions = computed<MultiSelectOption[]>(() =>
    this.languages()
      .filter((lang) => lang.code !== this.originalCode())
      .map((lang) => ({ value: lang.code, label: lang.name })),
  );

  protected readonly tabs = computed<LanguageTab[]>(() => [
    { id: ORIGINAL_TAB, code: this.originalCode() },
    ...this.translationCodes().map((code) => ({ id: code, code })),
  ]);
  protected readonly activeTab = signal<string>(ORIGINAL_TAB);

  /** Danh mục, tên theo ngôn ngữ đang chọn: tải lại khi đổi ngôn ngữ */
  protected readonly categories = toSignal(
    toObservable(this.language.current).pipe(
      switchMap(() => this.postsService.categories()),
    ),
    { initialValue: [] as CategoryOption[] },
  );

  /** Đang gửi (cả bài lẫn các bản dịch) */
  protected readonly saving = signal(false);
  /** Key dịch của thông báo lỗi trên đầu form (`.alert-inline`) */
  protected readonly formError = signal<string | null>(null);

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
  private readonly formChanged = controlVersion(() => this.form);
  /** Tab có ô đang báo lỗi: chấm đỏ + "(có lỗi)" cho trình đọc màn hình */
  protected readonly errorTabs = computed(() => {
    this.formChanged();
    return new Set(
      this.tabs()
        .filter((tab) => {
          const group = this.groupOf(tab);
          return !!group && showsError(group);
        })
        .map((tab) => tab.id),
    );
  });

  /** Lựa chọn của ô "Ngôn ngữ xem trước" trong hộp xem trước */
  private readonly previewTabs = computed<PreviewTab[]>(() =>
    this.tabs().map((tab) => ({
      id: tab.id,
      code: tab.code,
      name: this.languageName(tab.code),
      role: tab.id === ORIGINAL_TAB ? 'original' : 'translation',
    })),
  );
  private preview: NgbModalRef | null = null;

  /** Nhóm ô của tab bản dịch đã bỏ chọn: chọn lại thì nội dung vẫn còn */
  private readonly removedTranslations = new Map<string, TranslationForm>();

  constructor() {
    // Ngôn ngữ gốc mới không còn là bản dịch
    this.form.controls.languageCode.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((code) => {
        const codes = this.form.controls.translationCodes;
        if (codes.value.includes(code)) {
          codes.setValue(codes.value.filter((c) => c !== code));
        }
      });

    // Ô "Bản dịch" đổi: thêm / bỏ nhóm ô của từng tab
    this.form.controls.translationCodes.valueChanges
      .pipe(
        startWith(this.form.controls.translationCodes.value),
        pairwise(),
        takeUntilDestroyed(),
      )
      .subscribe(([previous, next]) => this.syncTranslations(previous, next));

    // Rời màn khi hộp xem trước đang mở (nút Back của trình duyệt): đóng hộp theo
    this.destroyRef.onDestroy(() => this.preview?.dismiss());
  }

  protected languageName(code: string): string {
    return this.languages().find((lang) => lang.code === code)?.name ?? code;
  }

  protected groupOf(tab: LanguageTab): TranslationForm {
    if (tab.id === ORIGINAL_TAB) return this.form.controls.original;
    // Tab vừa bỏ chọn: ngbNavOutlet còn kiểm tra pane của nó một lần trước khi hủy, nhóm ô đã cất vào removedTranslations
    return (this.form.controls.translations.controls[tab.code] ??
      this.removedTranslations.get(tab.code))!;
  }

  /** Mở hộp xem trước (docs mục 4.3): tab đang mở của form là ngôn ngữ xem trước */
  protected openPreview(): void {
    const ref = this.modals.open(PostPreviewComponent, {
      fullscreen: true,
      windowClass: 'post-preview',
      ariaLabelledBy: 'postPreviewTitle',
    });
    (ref.componentInstance as PostPreviewComponent).source.set({
      tabs: this.previewTabs,
      activeTab: this.activeTab,
      read: (tabId) => this.previewContent(tabId),
    });
    this.preview = ref;
    const clear = () => (this.preview = null);
    ref.result.then(clear, clear);
  }

  private previewContent(tabId: string): PreviewContent {
    const tab = this.tabs().find((t) => t.id === tabId) ?? this.tabs()[0];
    const { title, excerpt, content, status } = this.groupOf(tab).getRawValue();
    const { categoryId, thumbnail } = this.form.getRawValue();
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

  protected submit(formElement: HTMLFormElement): void {
    if (this.saving() || this.uploading()) return;
    this.formError.set(null);
    if (this.form.invalid) {
      this.showErrors(formElement);
      return;
    }

    const value = this.form.getRawValue();
    this.saving.set(true);
    this.postForm
      .create(toCreatePostBody(value))
      .pipe(
        switchMap((post) =>
          this.createTranslations(post.id, translationsToCreate(value)).pipe(
            map((failed) => ({ post, failed })),
          ),
        ),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ post, failed }) => this.saved(post, failed, value),
        error: (err: unknown) => this.createFailed(err, formElement),
      });
  }

  /** Lưu lần lượt từng bản dịch; bản lỗi không chặn bản sau. Trả các bản lỗi */
  private createTranslations(
    postId: number,
    bodies: CreateTranslationBody[],
  ): Observable<TranslationFailure[]> {
    return from(bodies).pipe(
      concatMap((body) =>
        this.postForm.addTranslation(postId, body).pipe(
          map(() => null),
          catchError((err: unknown) => of({ body, error: toApiError(err) })),
        ),
      ),
      filter((failure): failure is TranslationFailure => failure !== null),
      toArray(),
    );
  }

  private saved(
    post: AdminPostDetail,
    failed: TranslationFailure[],
    value: CreatePostValue,
  ): void {
    const failedTranslations: FailedTranslation[] = failed.map(
      ({ body, error }) => ({
        languageCode: body.languageCode,
        value: value.translations[body.languageCode],
        code: error.code,
        errors: error.errors,
      }),
    );
    if (failedTranslations.length) {
      this.toast.error('admin.post_form.translations_failed', {
        count: failedTranslations.length,
      });
    } else {
      this.toast.success('admin.post_form.save_success');
    }
    // Bài đã tạo: lưu tiếp (bản dịch lỗi, sửa bài) ở màn sửa bài. replaceUrl: Back không về form trống
    const state: PostEditNavigationState = { failedTranslations };
    void this.router.navigate(['/admin/posts', post.id, 'edit'], {
      state,
      replaceUrl: true,
    });
  }

  /** `POST /admin/posts` lỗi: chưa tạo gì, giữ nguyên form */
  private createFailed(err: unknown, formElement: HTMLFormElement): void {
    const error = toApiError(err);
    // Lỗi mạng, 5xx: errorInterceptor đã hiện toast
    if (error.status === 0 || error.status >= 500) return;
    if (error.code === 'VALIDATION_ERROR' && error.errors.length) {
      const { unmatched } = setServerErrors(this.form, error, {
        path: createPostErrorPath,
      });
      if (!unmatched.length) {
        this.showErrors(formElement);
        return;
      }
    }
    this.formError.set(errorKey(error.code));
  }

  /**
   * Báo lỗi: thông báo trên đầu form, mở tab có ô lỗi đầu tiên (phần dùng chung đứng trước các tab),
   * rồi đặt focus vào ô đó sau khi tab hiện ra.
   */
  private showErrors(formElement: HTMLFormElement): void {
    const sharedInvalid = (['languageCode', 'categoryId', 'thumbnail'] as const)
      .map((name) => this.form.controls[name])
      .some((control) => control.invalid);
    const invalidTab = this.tabs().find((tab) => this.groupOf(tab)?.invalid);
    this.formError.set(
      !sharedInvalid && invalidTab && this.tabs().length > 1
        ? 'admin.post_form.save_error_tab'
        : 'admin.post_form.save_error',
    );
    this.form.markAllAsTouched();
    if (!sharedInvalid && invalidTab) this.activeTab.set(invalidTab.id);
    afterNextRender(() => revealErrors(this.form, formElement), {
      injector: this.injector,
    });
  }

  private syncTranslations(previous: string[], next: string[]): void {
    const record = this.form.controls.translations;
    const removed = previous.filter((code) => !next.includes(code));
    const added = next.filter((code) => !previous.includes(code));

    for (const code of removed) {
      const group = record.controls[code];
      if (group) this.removedTranslations.set(code, group);
      record.removeControl(code);
    }
    for (const code of added) {
      record.addControl(
        code,
        this.removedTranslations.get(code) ??
          translationGroup({}, { optional: true }),
      );
      this.removedTranslations.delete(code);
    }

    if (removed.includes(this.activeTab())) this.activeTab.set(ORIGINAL_TAB);
    // Chọn đúng một ngôn ngữ: mở tab của nó để soạn. "Chọn tất cả" (nhiều ngôn ngữ một lúc) giữ tab đang mở
    if (added.length === 1) this.activeTab.set(added[0]);
  }

  private initialLanguage(): string {
    const languages = this.language.languages();
    const current = this.language.current();
    if (languages.some((lang) => lang.code === current)) return current;
    return this.language.defaultLanguage()?.code ?? languages[0]?.code ?? '';
  }
}

/** Lỗi lạ (không qua errorInterceptor) coi như lỗi mạng */
function toApiError(err: unknown): ApiError {
  return isApiError(err)
    ? err
    : { status: 0, code: 'NETWORK_ERROR', message: '', errors: [] };
}
