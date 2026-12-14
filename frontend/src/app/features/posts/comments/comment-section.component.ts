import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  linkedSignal,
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
import { catchError, finalize, map, of, startWith, switchMap } from 'rxjs';
import { ApiError } from '../../../core/api';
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
   * Số bình luận lúc tải bài, gồm cả trả lời (`commentCount` của `GET /posts/:slug`).
   * Không lấy từ API bình luận: API đó phân trang theo bình luận gốc.
   */
  readonly commentCount = input.required<number>();
  /** Người đang xem là tác giả bài hoặc Super Admin. Từng bình luận vẫn có `canDelete` riêng */
  readonly canDeleteComments = input(false);

  /** Số trên tiêu đề: theo input, cộng trừ tại chỗ khi gửi, xóa */
  readonly total = linkedSignal(() => this.commentCount());

  readonly loading = signal(true);
  /** Tải lỗi: errorInterceptor đã hiện toast (mạng, 5xx), không hiện "chưa có bình luận" */
  readonly failed = signal(false);
  readonly threads = signal<CommentThread[]>([]);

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
    // Đổi bản dịch (đổi ngôn ngữ, sang bài khác): tải lại, request cũ bị hủy
    toObservable(this.translationId)
      .pipe(
        switchMap((id) =>
          this.commentsService.list(id).pipe(
            map((page): CommentThread[] | null => page.items),
            catchError(() => of(null)),
            startWith(undefined),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((items) => {
        if (items === undefined) {
          this.loading.set(true);
          this.cancelReply();
          return;
        }
        this.loading.set(false);
        this.failed.set(items === null);
        this.threads.set(items ?? []);
      });
  }

  /** Gửi bình luận gốc: thêm lên đầu danh sách */
  protected submit(formElement: HTMLFormElement): void {
    if (this.sending() || !revealErrors(this.form, formElement)) return;
    this.sending.set(true);

    this.commentsService
      .create(this.translationId(), {
        content: this.form.controls.content.value.trim(),
      })
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (comment) => {
          this.threads.update((list) => [{ ...comment, replies: [] }, ...list]);
          this.total.update((n) => n + 1);
          this.form.reset();
        },
        error: (err: ApiError) => this.handleError(this.form, err),
      });
  }

  protected startReply(thread: CommentThread): void {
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
          this.threads.update((list) =>
            list.map((t) =>
              t.id === thread.id ? { ...t, replies: [...t.replies, reply] } : t,
            ),
          );
          this.total.update((n) => n + 1);
          this.cancelReply();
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
      action: this.commentsService.remove(comment.id),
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
      this.total.update((n) => Math.max(0, n - 1));
    } else {
      const replies =
        this.threads().find((t) => t.id === comment.id)?.replies.length ?? 0;
      this.threads.update((list) => list.filter((t) => t.id !== comment.id));
      this.total.update((n) => Math.max(0, n - 1 - replies));
      if (this.replyingTo() === comment.id) this.cancelReply();
    }
    this.toast.success('comment.deleted');
  }

  /** Lỗi dưới ô (400 theo field), còn lại toast theo `code` (429, 404 bài đã xóa...) */
  private handleError(
    form: typeof this.form | typeof this.replyForm,
    err: ApiError,
  ): void {
    if (err.status === 0 || err.status >= 500) return; // errorInterceptor đã hiện toast
    if (err.code === 'VALIDATION_ERROR') {
      const { unmatched } = setServerErrors(form, err);
      if (!unmatched.length) return;
    }
    this.toast.error(errorKey(err.code));
  }
}
