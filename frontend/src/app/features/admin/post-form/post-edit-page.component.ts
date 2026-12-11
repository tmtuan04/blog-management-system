import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { isApiError } from '../../../core/api';
import { LanguageService } from '../../../core/i18n/language.service';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';
import { ThumbUploadComponent } from '../../../shared/components/thumb-upload/thumb-upload.component';
import { FieldErrorComponent, InvalidDirective } from '../../../shared/forms';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { ErrorPageComponent } from '../../errors/error-page.component';
import { CategoryOption, PostStatus } from '../posts/admin-posts.models';
import { AdminPostsService } from '../posts/admin-posts.service';
import {
  EditPostForm,
  POST_FORM_MESSAGES,
  TranslationForm,
  editPostForm,
  translationGroup,
} from './post-form.form';
import { AdminPostDetail, AdminPostTranslation } from './post-form.models';
import { PostFormService } from './post-form.service';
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
  /** Vừa bấm "Thêm bản dịch": form điền sẵn từ bản gốc, lưu bằng `POST .../translations` */
  | { kind: 'new'; code: string }
  /** Ngôn ngữ đang hoạt động chưa có bản dịch: empty-state với nút "Thêm bản dịch" */
  | { kind: 'missing'; code: string };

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
  /** Ngôn ngữ vừa bấm "Thêm bản dịch", chưa lưu */
  private readonly added = signal<readonly string[]>([]);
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
      else
        tabs.push({
          kind: this.added().includes(code) ? 'new' : 'missing',
          code,
        });
    }
    for (const translation of post.translations) {
      if (translation !== original && !active.includes(translation.code)) {
        tabs.push(saved(translation));
      }
    }
    return tabs;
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
        this.state.set(state);
        if (state.status === 'ready') {
          this.added.set([]);
          this.activeTab.set(state.post.languageCode);
        }
      });
  }

  protected groupOf(form: EditPostForm, code: string): TranslationForm {
    return form.controls.translations.controls[code];
  }

  protected dotClass(tab: EditTab): string {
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
