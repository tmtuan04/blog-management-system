import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { isApiError } from '../../../core/api';
import { LanguageService } from '../../../core/i18n/language.service';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';
import { ThumbUploadComponent } from '../../../shared/components/thumb-upload/thumb-upload.component';
import { FieldErrorComponent, InvalidDirective } from '../../../shared/forms';
import { ErrorPageComponent } from '../../errors/error-page.component';
import { CategoryOption } from '../posts/admin-posts.models';
import { AdminPostsService } from '../posts/admin-posts.service';
import {
  EditPostForm,
  POST_FORM_MESSAGES,
  editPostForm,
} from './post-form.form';
import { AdminPostDetail } from './post-form.models';
import { PostFormService } from './post-form.service';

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
  ],
  templateUrl: './post-edit-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditPageComponent {
  private readonly postForm = inject(PostFormService);
  private readonly postsService = inject(AdminPostsService);
  private readonly language = inject(LanguageService);

  protected readonly messages = POST_FORM_MESSAGES;

  /** `:id` của route (withComponentInputBinding) */
  readonly id = input.required<string>();

  readonly state = signal<PostEditState>({ status: 'loading' });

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
      .subscribe((state) => this.state.set(state));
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
