import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Subject,
  catchError,
  finalize,
  map,
  of,
  startWith,
  switchMap,
  takeUntil,
  throwError,
} from 'rxjs';
import { ApiError, isApiError } from '../../../core/api';
import { AuthService } from '../../../core/auth/auth.service';
import { errorKey } from '../../../core/i18n/error-key';
import { AvatarComponent } from '../../../shared/components/avatar/avatar.component';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
  setServerErrors,
} from '../../../shared/forms';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { CommentThread, PostComment } from './comments.models';
import { CommentsService } from './comments.service';

/** Giống `COMMENT_MAX_LENGTH` của backend (CreateCommentDto) */
export const COMMENT_MAX_LENGTH = 1000;

/**
 * Khối bình luận dưới bài (UC08, B5), markup theo `comment-section` của `html/public/post-detail.html`.
 * - Khách: "Đăng nhập để bình luận" (về lại bài sau khi đăng nhập). Đã đăng nhập: form bình luận.
 * - Danh sách: bình luận gốc mới nhất trước, trả lời 1 cấp (trả lời không có nút "Trả lời").
 * - Gửi, trả lời, xóa: cập nhật danh sách và số bình luận tại chỗ, không tải lại trang.
 * - Nội dung là văn bản thuần, hiện bằng `{{ }}` (không bao giờ `innerHTML`).
 * - Mỗi lần tải 50 bình luận gốc, còn nữa thì có nút "Xem thêm bình luận".
 * Đổi ngôn ngữ có thể chỉ đổi `translationId` mà giữ component: tải lại theo input.
 */
@Component({
  selector: 'app-comment-section',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    AvatarComponent,
    EmptyStateComponent,
    SubmitButtonComponent,
    FieldErrorComponent,
    InvalidDirective,
    LocalDatePipe,
  ],
  templateUrl: './comment-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentSectionComponent {
  private readonly commentsService = inject(CommentsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);

  /** Id bản dịch đang xem: `GET`, `POST /post-translations/:id/comments` */
  readonly translationId = input.required<number>();
  /**
   * Số bình luận gồm cả trả lời (`commentCount` của `GET /posts/:slug`), cộng trừ tại chỗ khi gửi, xóa.
   * Bind hai chiều để số trên đầu bài đổi theo. Không lấy từ API bình luận: API đó phân trang theo bình luận gốc.
   */
  readonly commentCount = model.required<number>();

  readonly loading = signal(true);
  /** Tải lỗi: errorInterceptor đã hiện toast (mạng, 5xx), không hiện "chưa có bình luận" */
  readonly failed = signal(false);
  readonly threads = signal<CommentThread[]>([]);
  /** Đã có danh sách: chưa có thì chưa cho gửi, bình luận mới sẽ bị danh sách tải về ghi đè */
  readonly ready = computed(() => !this.loading() && !this.failed());

  readonly hasMore = signal(false);
  readonly loadingMore = signal(false);
  /** Trang cuối đã tải */
  private lastPage = 1;
  /** Đã xóa bình luận gốc sau lần tải cuối: các trang sau dồn lên, phải tải lại `lastPage` để không sót */
  private pageShifted = false;

  /** `canDelete` tính theo người gửi request: đăng nhập ở tab khác thì phải tải lại */
  private readonly viewerId = computed(() => this.auth.user()?.id ?? null);
  private readonly retryCount = signal(0);
  private readonly listSource = computed(() => ({
    translationId: this.translationId(),
    viewerId: this.viewerId(),
    retry: this.retryCount(),
  }));
  /** Tải lại từ đầu: hủy request "Xem thêm" đang chạy */
  private readonly reset$ = new Subject<void>();

  readonly sending = signal(false);
  readonly replying = signal(false);
  /** Bình luận gốc đang mở form trả lời */
  readonly replyingTo = signal<number | null>(null);

  protected readonly maxLength = COMMENT_MAX_LENGTH;
  protected readonly lengthMessages = {
    required: 'validation.comment_length',
    length: 'validation.comment_length',
  };

  readonly form = this.fb.group({
    content: [
      '',
      [AppValidators.required, AppValidators.length(1, COMMENT_MAX_LENGTH)],
    ],
  });
  readonly replyForm = this.fb.group({
    content: [
      '',
      [AppValidators.required, AppValidators.length(1, COMMENT_MAX_LENGTH)],
    ],
  });

  /** Bộ đếm "0 / 1000" */
  readonly contentLength = toSignal(
    this.form.controls.content.valueChanges.pipe(map((v) => v.length)),
    { initialValue: 0 },
  );
  readonly replyLength = toSignal(
    this.replyForm.controls.content.valueChanges.pipe(map((v) => v.length)),
    { initialValue: 0 },
  );

  constructor() {
    // Đổi bản dịch (đổi ngôn ngữ, sang bài khác), đổi người xem, bấm Thử lại: tải lại, request cũ bị hủy
    toObservable(this.listSource)
      .pipe(
        switchMap(({ translationId }) =>
          this.commentsService.list(translationId).pipe(
            catchError(() => of(null)),
            startWith(undefined),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        if (page === undefined) {
          this.reset$.next();
          this.loading.set(true);
          this.failed.set(false);
          this.cancelReply();
          return;
        }
        this.loading.set(false);
        this.failed.set(page === null);
        this.threads.set(page?.items ?? []);
        this.hasMore.set(!!page && page.meta.page < page.meta.totalPages);
        this.lastPage = 1;
        this.pageShifted = false;
      });
  }

  protected retry(): void {
    this.retryCount.update((n) => n + 1);
  }

  /** "Xem thêm bình luận": nối trang sau vào danh sách, bỏ bình luận đã có (có người vừa gửi nên trang bị lệch) */
  protected loadMore(): void {
    if (this.loadingMore() || !this.hasMore()) return;
    const page = this.pageShifted ? this.lastPage : this.lastPage + 1;
    this.pageShifted = false;
    this.loadingMore.set(true);

    this.commentsService
      .list(this.translationId(), page)
      .pipe(
        takeUntil(this.reset$),
        finalize(() => this.loadingMore.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ items, meta }) => {
          this.lastPage = page;
          this.hasMore.set(meta.page < meta.totalPages);
          this.threads.update((list) => mergeThreads(list, items));
        },
        error: (err: ApiError) => {
          // Lần sau tải lại từ trang cuối đã có: không sót dù trang đã dồn lên
          this.pageShifted = page === this.lastPage || this.pageShifted;
          this.toastError(err);
        },
      });
  }

  /** Gửi bình luận gốc: thêm lên đầu danh sách */
  protected submit(formElement: HTMLFormElement): void {
    if (!this.ready() || this.sending()) return;
    if (!revealErrors(this.form, formElement)) return;
    const translationId = this.translationId();
    this.sending.set(true);

    this.commentsService
      .create(translationId, {
        content: this.form.controls.content.value.trim(),
      })
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (comment) => {
          this.form.reset();
          // Đã sang bản dịch khác trong lúc gửi: bình luận không thuộc danh sách đang hiện
          if (translationId !== this.translationId()) return;
          this.threads.update((list) =>
            mergeThreads(list, [{ ...comment, replies: [] }]),
          );
          this.commentCount.update((n) => n + 1);
        },
        error: (err: ApiError) => this.handleError(this.form, err),
      });
  }

  protected startReply(thread: CommentThread): void {
    // Form của bình luận này đang mở: giữ nội dung đang gõ
    if (this.replyingTo() === thread.id) return;
    this.replyForm.reset();
    this.replyingTo.set(thread.id);
  }

  protected cancelReply(): void {
    this.replyingTo.set(null);
    this.replyForm.reset();
  }

  /** Gửi trả lời: thêm vào cuối các trả lời của bình luận gốc đó */
  protected submitReply(
    thread: CommentThread,
    formElement: HTMLFormElement,
  ): void {
    if (this.replying() || !revealErrors(this.replyForm, formElement)) return;
    this.replying.set(true);

    this.commentsService
      .create(this.translationId(), {
        content: this.replyForm.controls.content.value.trim(),
        parentId: thread.id,
      })
      .pipe(
        finalize(() => this.replying.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (reply) => {
          if (this.replyingTo() === thread.id) this.cancelReply();
          // Bình luận gốc không còn trong danh sách (vừa xóa, đã sang bản dịch khác)
          if (!this.threads().some((t) => t.id === thread.id)) return;
          this.threads.update((list) =>
            list.map((t) =>
              t.id === thread.id ? { ...t, replies: [...t.replies, reply] } : t,
            ),
          );
          this.commentCount.update((n) => n + 1);
        },
        error: (err: ApiError) => this.handleError(this.replyForm, err),
      });
  }

  /**
   * Xóa qua hộp xác nhận (`confirm-dialog` giữ mở, nút quay đến khi API xong).
   * `parent`: bình luận gốc chứa trả lời này; `null` khi xóa bình luận gốc (xóa luôn các trả lời).
   */
  protected async remove(
    comment: PostComment,
    parent: CommentThread | null,
  ): Promise<void> {
    const deleted = await this.confirm.open({
      title: 'comment.delete_title',
      message: 'comment.delete_warning',
      // 404: đã bị xóa ở nơi khác, coi như xóa xong để bỏ khỏi danh sách
      action: this.commentsService
        .remove(comment.id)
        .pipe(
          catchError((err: unknown) =>
            isApiError(err) && err.status === 404
              ? of(undefined)
              : throwError(() => err),
          ),
        ),
    });
    if (!deleted) return;

    if (parent) {
      this.threads.update((list) =>
        list.map((t) =>
          t.id === parent.id
            ? { ...t, replies: t.replies.filter((r) => r.id !== comment.id) }
            : t,
        ),
      );
      this.commentCount.update((n) => Math.max(0, n - 1));
    } else {
      const replies =
        this.threads().find((t) => t.id === comment.id)?.replies.length ?? 0;
      this.threads.update((list) => list.filter((t) => t.id !== comment.id));
      this.commentCount.update((n) => Math.max(0, n - 1 - replies));
      this.pageShifted = true;
      if (this.replyingTo() === comment.id) this.cancelReply();
    }
    this.toast.success('comment.deleted');
  }

  /** Lỗi dưới ô (400 theo field), còn lại toast theo `code` (429, 404 bài đã xóa...) */
  private handleError(
    form: typeof this.form | typeof this.replyForm,
    err: ApiError,
  ): void {
    if (err.code === 'VALIDATION_ERROR') {
      // Độ dài đã kiểm ở form, backend chỉ còn báo lỗi có thẻ HTML (Q5)
      const { unmatched } = setServerErrors(form, err, {
        keys: { content: 'validation.comment_html' },
      });
      if (!unmatched.length) return;
    }
    this.toastError(err);
  }

  private toastError(err: ApiError): void {
    if (err.status === 0 || err.status >= 500) return; // errorInterceptor đã hiện toast
    this.toast.error(errorKey(err.code));
  }
}

/** Gộp theo `id` (giữ bản đang hiện), mới nhất trước như backend */
function mergeThreads(
  current: CommentThread[],
  added: CommentThread[],
): CommentThread[] {
  const ids = new Set(current.map((t) => t.id));
  return [...current, ...added.filter((t) => !ids.has(t.id))].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
  );
}
