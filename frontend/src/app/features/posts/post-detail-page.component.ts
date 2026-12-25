import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  Observable,
  Subject,
  catchError,
  map,
  merge,
  of,
  skip,
  startWith,
  switchMap,
} from 'rxjs';
import { isApiError } from '../../core/api';
import { PostCard } from '../../core/models/post-card.model';
import { LanguageService } from '../../core/i18n/language.service';
import { PageTitle } from '../../core/i18n/page-title.service';
import { ToastService } from '../../shared/components/toast/toast.service';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { PostCardComponent } from '../../shared/components/post-card/post-card.component';
import { LocalDatePipe } from '../../shared/pipes/local-date.pipe';
import { UploadUrlPipe } from '../../shared/pipes/upload-url.pipe';
import { ErrorPageComponent } from '../errors/error-page.component';
import { CommentSectionComponent } from './comments/comment-section.component';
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
 *
 * Đổi ngôn ngữ (dòng ngôn ngữ của bài hoặc bộ chọn trên header, UC09, mục 3.4): slug là của từng
 * bản dịch, gọi slug cũ với ngôn ngữ mới sẽ 404, nên không tải lại slug cũ mà chuyển sang slug của
 * ngôn ngữ mới, xem `followLanguage()`.
 */
@Component({
  selector: 'app-post-detail-page',
  imports: [
    RouterLink,
    TranslatePipe,
    AvatarComponent,
    CommentSectionComponent,
    ErrorPageComponent,
    LocalDatePipe,
    PostCardComponent,
    UploadUrlPipe,
  ],
  templateUrl: './post-detail-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostDetailPageComponent {
  private readonly postsService = inject(PostsService);
  private readonly pageTitle = inject(PageTitle);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly language = inject(LanguageService);

  /** Slug của bản dịch ở ngôn ngữ đang chọn, từ route `posts/:slug` */
  readonly slug = input.required<string>();

  readonly state = signal<PostDetailState>({ status: 'loading' });

  /**
   * Số bình luận của bài đang hiện, khối bình luận cộng trừ khi gửi, xóa (UC08).
   * Tách khỏi `state`: sửa `state` sẽ tải lại bài liên quan.
   */
  readonly commentCount = linkedSignal(() => {
    const state = this.state();
    return state.status === 'ready' ? state.post.commentCount : 0;
  });

  /**
   * "Bài viết cùng danh mục": tối đa 4 bài, cùng ngôn ngữ, bỏ bài đang xem. Rỗng khi đang tải,
   * khi lỗi, hoặc bài chưa tải xong: khối bị ẩn, không làm hỏng phần bài đã hiện.
   */
  readonly related = signal<PostCard[]>([]);

  /** Tải lại slug đang mở mà URL không đổi (xem `followLanguage()`) */
  private readonly reload$ = new Subject<void>();

  constructor() {
    merge(toObservable(this.slug), this.reload$.pipe(map(() => this.slug())))
      .pipe(
        switchMap((slug) => this.load(slug)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.state.set(state);
        this.updateTitle(state);
      });

    // Mỗi lần bài tải xong (slug mới, hoặc cùng slug bằng ngôn ngữ mới) thì tải bài liên quan.
    // Chờ bài xong mới gọi: `/related` của slug sai cũng 404, gọi song song chỉ thêm request thừa.
    toObservable(this.state)
      .pipe(
        switchMap((state) =>
          state.status === 'ready' ? this.loadRelated(state.post.slug) : of([]),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((posts) => this.related.set(posts));

    // Bỏ giá trị đầu: đó là ngôn ngữ lúc mở màn, bài đang tải theo ngôn ngữ đó
    toObservable(this.language.current)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe((code) => this.followLanguage(code));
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

  /** Lỗi thì ẩn khối (lỗi mạng, 5xx đã có toast của errorInterceptor). Đổi bài thì xóa danh sách cũ ngay. */
  private loadRelated(slug: string): Observable<PostCard[]> {
    return this.postsService.getRelated(slug).pipe(
      catchError(() => of<PostCard[]>([])),
      startWith<PostCard[]>([]),
    );
  }

  /**
   * Bấm một ngôn ngữ trên dòng "Bài viết này có ở các ngôn ngữ" (UC06): chỉ đổi ngôn ngữ như UC09.
   * Không tự điều hướng: `use()` đặt `current` sau khi tải xong file dịch, điều hướng trước đó thì
   * request slug mới vẫn mang `Accept-Language` cũ và nhận 404. Chuyển slug do `followLanguage()`
   * làm, chung cho cả bộ chọn ngôn ngữ trên header.
   * Luôn chặn mở link (cả Ctrl+click): tab mới đọc ngôn ngữ đã lưu (cũ) nên slug này sẽ 404.
   */
  protected switchLanguage(event: Event, code: string): void {
    event.preventDefault();
    void this.language.use(code);
  }

  /**
   * Sau khi đổi ngôn ngữ (`current` đã đổi, file dịch đã tải, request sau mang `Accept-Language` mới):
   * - Bài đang hiện có bản dịch ở ngôn ngữ mới: chuyển sang `/posts/<slug của bản dịch>`. Slug chỉ
   *   duy nhất trong cùng ngôn ngữ, nên bản dịch có thể trùng slug với bản đang xem: URL không đổi,
   *   tự tải lại.
   * - Không có bản dịch: về trang chủ `/` (mục 3.4) kèm toast `info` `post.no_translation` để người
   *   đọc biết vì sao bài biến mất. Tên ngôn ngữ lấy từ danh sách ngôn ngữ đang hoạt động, không có
   *   thì dùng mã.
   * - Chưa có bài (đang tải, 404, lỗi): tải lại slug đang mở bằng ngôn ngữ mới. Request đang chạy
   *   mang ngôn ngữ cũ thì bị hủy. Link bản `en` mở khi đang chọn `vi` (404) sẽ hiện được sau khi đổi.
   *
   * Dùng `replaceUrl`: Back về slug cũ sẽ gọi slug đó bằng ngôn ngữ mới và nhận 404.
   */
  private followLanguage(code: string): void {
    const state = this.state();
    if (state.status !== 'ready') {
      this.reload$.next();
      return;
    }
    const translation = state.post.availableLanguages.find(
      (lang) => lang.code === code,
    );
    if (!translation) {
      const language =
        this.language.languages().find((lang) => lang.code === code)?.name ??
        code;
      this.toast.info('post.no_translation', { language });
      void this.router.navigateByUrl('/', { replaceUrl: true });
    } else if (translation.slug === this.slug()) {
      this.reload$.next();
    } else {
      void this.router.navigate(['/posts', translation.slug], {
        replaceUrl: true,
      });
    }
  }

  private updateTitle(state: PostDetailState): void {
    if (state.status === 'ready') {
      this.pageTitle.set(state.post.title);
    } else if (state.status === 'not-found') {
      this.pageTitle.set(this.translate.instant('error.not_found_title'));
    }
  }
}
