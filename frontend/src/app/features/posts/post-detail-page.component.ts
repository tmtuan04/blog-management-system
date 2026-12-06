import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { isApiError } from '../../core/api';
import { LanguageService } from '../../core/i18n/language.service';
import { PageTitle } from '../../core/i18n/page-title.service';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { LocalDatePipe } from '../../shared/pipes/local-date.pipe';
import { UploadUrlPipe } from '../../shared/pipes/upload-url.pipe';
import { ErrorPageComponent } from '../errors/error-page.component';
import { PostDetail } from './post-detail.models';
import { PostsService } from './posts.service';

/** Trạng thái tải bài: mỗi lúc chỉ ở một trạng thái */
export type PostDetailState =
  | { status: 'loading' }
  | { status: 'ready'; post: PostDetail }
  /** API trả 404: slug sai, bài chưa đăng, hoặc không có bản dịch ở ngôn ngữ đang chọn */
  | { status: 'not-found' }
  /** Lỗi mạng, 5xx: errorInterceptor đã hiện toast, màn để trống phần thân */
  | { status: 'failed' };

/**
 * Màn chi tiết bài `/posts/:slug` (UC06, docs/phase-4-frontend.md mục 4.1), markup theo
 * `html/public/post-detail.html`.
 *
 * Dữ liệu tải theo `slug` (tham số route vào thẳng `input()`). Đổi sang bài khác trên cùng màn
 * (bài liên quan, đổi ngôn ngữ) thì Angular giữ component, `slug` đổi, `switchMap` hủy request cũ.
 * Không tải lại theo `language.current`: slug là của từng bản dịch, gọi slug cũ với ngôn ngữ mới sẽ 404.
 * Đổi ngôn ngữ thì chuyển sang slug của ngôn ngữ mới (mục 3.4).
 */
@Component({
  selector: 'app-post-detail-page',
  imports: [
    RouterLink,
    TranslatePipe,
    AvatarComponent,
    ErrorPageComponent,
    LocalDatePipe,
    UploadUrlPipe,
  ],
  templateUrl: './post-detail-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostDetailPageComponent {
  private readonly postsService = inject(PostsService);
  private readonly pageTitle = inject(PageTitle);
  private readonly translate = inject(TranslateService);
  protected readonly language = inject(LanguageService);

  /** Slug của bản dịch ở ngôn ngữ đang chọn, từ route `posts/:slug` */
  readonly slug = input.required<string>();

  readonly state = signal<PostDetailState>({ status: 'loading' });

  constructor() {
    toObservable(this.slug)
      .pipe(
        switchMap((slug) => this.load(slug)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.state.set(state);
        this.updateTitle(state);
      });
  }

  /** Gọi API đúng một lần cho mỗi slug. Lỗi bắt trong luồng con để đổi slug sau đó vẫn tải được. */
  private load(slug: string): Observable<PostDetailState> {
    return this.postsService.getBySlug(slug).pipe(
      map((post): PostDetailState => ({ status: 'ready', post })),
      catchError((err: unknown) =>
        of<PostDetailState>(
          isApiError(err) && err.status === 404
            ? { status: 'not-found' }
            : { status: 'failed' },
        ),
      ),
      startWith<PostDetailState>({ status: 'loading' }),
    );
  }

  /**
   * Bấm một ngôn ngữ trên dòng "Bài viết này có ở các ngôn ngữ" (UC06): chỉ đổi ngôn ngữ như UC09.
   * Không tự điều hướng: `use()` đặt `current` sau khi tải xong file dịch, điều hướng trước đó thì
   * request slug mới vẫn mang `Accept-Language` cũ và nhận 404. Chuyển slug do phần theo dõi
   * `language.current` làm, chung cho cả bộ chọn ngôn ngữ trên header.
   * Luôn chặn mở link (cả Ctrl+click): tab mới đọc ngôn ngữ đã lưu (cũ) nên slug này sẽ 404.
   */
  protected switchLanguage(event: Event, code: string): void {
    event.preventDefault();
    void this.language.use(code);
  }

  private updateTitle(state: PostDetailState): void {
    if (state.status === 'ready') {
      this.pageTitle.set(state.post.title);
    } else if (state.status === 'not-found') {
      this.pageTitle.set(this.translate.instant('error.not_found_title'));
    }
  }
}
