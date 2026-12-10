import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  WritableSignal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../../core/auth/auth.service';
import { AvatarComponent } from '../../../shared/components/avatar/avatar.component';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { UploadUrlPipe } from '../../../shared/pipes/upload-url.pipe';
import { PostStatus } from '../posts/admin-posts.models';

/** Một lựa chọn của ô "Ngôn ngữ xem trước": một tab ngôn ngữ của form */
export interface PreviewTab {
  /** Id tab trên form */
  id: string;
  /** Mã ngôn ngữ, gắn `lang` cho bản xem trước */
  code: string;
  name: string;
  /** Vai trò của bản trong tab, hiện sau tên: "Tiếng Việt · Bản gốc" */
  role: 'original' | 'translation';
}

/** Nội dung bài của một tab, đọc từ form lúc xem trước */
export interface PreviewContent {
  title: string;
  excerpt: string;
  /** HTML từ `rich-text-editor` */
  content: string;
  status: PostStatus;
  categoryName: string | null;
  /** Đường dẫn trong uploads/ */
  thumbnail: string | null;
}

/**
 * Màn soạn bài đưa cho hộp xem trước. `activeTab` là tab đang mở của form: đổi ngôn ngữ trong hộp thì
 * tab trên form đổi theo (như phase 2).
 */
export interface PostPreviewSource {
  tabs: Signal<PreviewTab[]>;
  activeTab: WritableSignal<string>;
  read: (tabId: string) => PreviewContent;
}

export type PreviewDevice = 'desktop' | 'mobile';

/** Giống `calculateReadingMinutes` của backend (phase-3-backend.md mục 4.2) */
const WORDS_PER_MINUTE = 200;

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:[a-z]+|#\d+|#x[\da-f]+);/gi, ' ')
    .trim();
}

export function readingMinutes(html: string): number {
  const text = plainText(html);
  const words = text ? text.split(/\s+/).length : 0;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/**
 * Hộp xem trước bài đang soạn (UC13, việc A5): khối `post-preview` của `html/admin/post-create.html`.
 * Mở bằng `NgbModal` (`fullscreen`, `windowClass: 'post-preview'`), truyền dữ liệu qua `source.set(...)`.
 *
 * Khác phase 2 (docs/phase-4-frontend.md mục 4.3): không dùng iframe, bài hiện ngay trong hộp
 * (`.post-preview__page`) với markup của trang chi tiết bài viết. Chế độ Mobile chỉ thu hẹp khung 390px;
 * media query vẫn theo màn thật nên chỗ đổi bố cục theo breakpoint khác bản mobile thật.
 * Tác giả là người đang đăng nhập, ngày đăng là hôm nay, lượt xem và bình luận là 0.
 */
@Component({
  selector: 'app-post-preview',
  imports: [TranslatePipe, AvatarComponent, LocalDatePipe, UploadUrlPipe],
  // NgbModal đặt thẻ host giữa .modal-content và header/body: host phải là cột flex cao hết hộp
  // để .post-preview__body giãn hết phần còn lại như phase 2
  host: { class: 'd-flex flex-column h-100' },
  template: `
    @let p = preview();
    <div class="modal-header post-preview__header">
      <h2 class="post-preview__title" id="postPreviewTitle">
        <span>{{ 'admin.post_form.preview' | translate }}</span>
        @if (p) {
          <span class="post-preview__status">
            · {{ 'post.status.' + p.status | translate }}</span
          >
        }
      </h2>

      <!-- Ngôn ngữ xem trước: đổi ở đây thì tab ngôn ngữ trên form đổi theo. Chỉ một tab thì không có ô -->
      @if (tabs().length > 1) {
        <label class="visually-hidden" for="postPreviewLanguage">{{
          'admin.post_preview.language' | translate
        }}</label>
        <select
          #languageSelect
          class="form-select form-select-sm post-preview__language"
          id="postPreviewLanguage"
          (change)="selectTab(languageSelect.value)"
        >
          @for (tab of tabs(); track tab.id) {
            <option [value]="tab.id" [selected]="tab.id === activeTab()">
              {{ tab.name }} ·
              {{
                (tab.role === 'original'
                  ? 'admin.post_form.original'
                  : 'admin.post_form.translation'
                ) | translate
              }}
            </option>
          }
        </select>
      }

      <!-- Chỉ có từ md trở lên: màn hẹp thì bản xem trước đã là bản mobile -->
      <div
        class="post-preview__devices"
        role="group"
        [attr.aria-label]="'admin.post_preview.device' | translate"
      >
        <button
          type="button"
          class="post-preview__device"
          [attr.aria-pressed]="device() === 'desktop'"
          (click)="device.set('desktop')"
        >
          <i class="bi bi-laptop" aria-hidden="true"></i>
          <span>{{ 'admin.post_preview.desktop' | translate }}</span>
        </button>
        <button
          type="button"
          class="post-preview__device"
          [attr.aria-pressed]="device() === 'mobile'"
          (click)="device.set('mobile')"
        >
          <i class="bi bi-phone" aria-hidden="true"></i>
          <span>{{ 'admin.post_preview.mobile' | translate }}</span>
        </button>
      </div>

      <button
        type="button"
        class="btn-close"
        [attr.aria-label]="'common.close' | translate"
        (click)="modal.dismiss()"
      ></button>
    </div>
    <div class="modal-body post-preview__body">
      <div class="post-preview__frame" [attr.data-device]="device()">
        <!-- Vùng cuộn thay cho iframe của phase 2. Mở hộp thì focus ở đây: phím mũi tên cuộn bài ngay -->
        <div
          ngbAutofocus
          class="post-preview__page"
          [attr.lang]="lang()"
          [attr.aria-label]="'admin.post_preview.frame_title' | translate"
          role="region"
          tabindex="0"
        >
          @if (p) {
            <div class="site-body">
              <div class="site-body__main">
                <!-- Markup như post-detail-page (phần đầu bài, ảnh bìa, nội dung), không có link -->
                <article class="post-detail">
                  <header>
                    @if (p.title.trim(); as title) {
                      <h1 class="post-detail__title text-post-title">
                        {{ title }}
                      </h1>
                    } @else {
                      <h1
                        class="post-detail__title text-post-title text-body-tertiary"
                      >
                        {{ 'admin.post_preview.empty_title' | translate }}
                      </h1>
                    }
                    @if (p.excerpt.trim(); as excerpt) {
                      <p class="post-detail__subtitle">{{ excerpt }}</p>
                    }

                    <div class="post-detail__author">
                      @if (author(); as user) {
                        <app-avatar
                          size="lg"
                          [name]="user.fullName"
                          [src]="user.avatar"
                          decorative
                        />
                      }
                      <div class="post-detail__author-info">
                        <div class="post-detail__author-line">
                          <span class="post-detail__author-name">{{
                            author()?.fullName
                          }}</span>
                          @if (p.categoryName) {
                            <span class="post-detail__sep" aria-hidden="true"
                              >·</span
                            >
                            <span class="post-detail__category">{{
                              p.categoryName
                            }}</span>
                          }
                        </div>
                        <div class="post-detail__meta text-meta">
                          <span
                            >{{ minutes() }}
                            <span>{{ 'post.min_read' | translate }}</span></span
                          >
                          <span aria-hidden="true">·</span>
                          <time [attr.datetime]="today">{{
                            today | localDate
                          }}</time>
                        </div>
                      </div>
                    </div>

                    <div class="post-detail__actions">
                      <span
                        ><i class="bi bi-eye" aria-hidden="true"></i>0
                        <span class="visually-hidden">{{
                          'post.views' | translate
                        }}</span></span
                      >
                      <span
                        ><i class="bi bi-chat" aria-hidden="true"></i>0
                        <span class="visually-hidden">{{
                          'comment.count' | translate
                        }}</span></span
                      >
                    </div>
                  </header>

                  @if (p.thumbnail | uploadUrl; as cover) {
                    <figure class="post-detail__cover">
                      <img [src]="cover" alt="" />
                    </figure>
                  }

                  @if (hasContent()) {
                    <!-- HTML từ editor; Angular lọc khi gắn innerHTML như trang chi tiết (mục 3.8) -->
                    <div
                      class="post-detail__content prose"
                      [innerHTML]="p.content"
                    ></div>
                  } @else {
                    <div class="post-detail__content prose">
                      <p class="text-body-tertiary">
                        {{ 'admin.post_preview.empty_content' | translate }}
                      </p>
                    </div>
                  }
                </article>
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostPreviewComponent {
  protected readonly modal = inject(NgbActiveModal);
  protected readonly author = inject(AuthService).user;

  readonly source = signal<PostPreviewSource | null>(null);
  readonly device = signal<PreviewDevice>('desktop');

  protected readonly tabs = computed(() => this.source()?.tabs() ?? []);
  protected readonly activeTab = computed(
    () => this.source()?.activeTab() ?? '',
  );
  /** Đọc form lúc mở và mỗi lần đổi ngôn ngữ: form nằm dưới hộp nên không đổi khi hộp đang mở */
  protected readonly preview = computed(() => {
    const source = this.source();
    return source ? source.read(source.activeTab()) : null;
  });
  protected readonly lang = computed(
    () => this.tabs().find((tab) => tab.id === this.activeTab())?.code ?? null,
  );
  protected readonly minutes = computed(() =>
    readingMinutes(this.preview()?.content ?? ''),
  );
  /** Editor trống vẫn có thể còn thẻ rỗng (`<p></p>`): có chữ hoặc có ảnh mới tính là có nội dung */
  protected readonly hasContent = computed(() => {
    const html = this.preview()?.content ?? '';
    return plainText(html) !== '' || /<img\b/i.test(html);
  });
  protected readonly today = new Date().toISOString();

  protected selectTab(id: string): void {
    this.source()?.activeTab.set(id);
  }
}
