import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { LanguageService } from '../../../core/i18n/language.service';
import { PublicCategory } from '../../../core/models/category.model';
import { PostCard } from '../../../core/models/post-card.model';
import { PublicService } from '../../../core/public/public.service';
import { PostCardComponent } from '../post-card/post-card.component';

/**
 * Sidebar của các trang đọc (`.site-body__aside`, chỉ hiện từ lg): "Đọc nhiều nhất", "Danh mục" có số bài,
 * link trang tĩnh. Markup theo `html/public/index.html`, `category.html`.
 *
 * "Đọc nhiều nhất" tự tải theo ngôn ngữ đang chọn, lỗi thì ẩn khối (lỗi mạng, 5xx đã có toast của
 * errorInterceptor). Danh mục nhận từ màn, vì màn đã tải cho dãy chip phía trên.
 *
 * @example <aside appPublicAside [categories]="categories()"></aside>
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- gắn lên <aside> trong .site-body, không bọc thêm thẻ làm lệch flex
  selector: 'aside[appPublicAside]',
  imports: [RouterLink, TranslatePipe, PostCardComponent],
  host: { class: 'site-body__aside' },
  template: `
    @if (popular(); as popular) {
      @if (popular.length) {
        <section class="aside-section" aria-labelledby="mostReadHeading">
          <h2 class="aside-section__title" id="mostReadHeading">
            {{ 'post.most_read' | translate }}
          </h2>
          <ol class="list-unstyled mb-0">
            @for (post of popular; track post.slug) {
              <li><app-post-card [post]="post" variant="compact" /></li>
            }
          </ol>
        </section>
      }
    } @else {
      <section class="aside-section placeholder-glow" aria-hidden="true">
        <span class="placeholder col-6 aside-section__title"></span>
        @for (i of [1, 2, 3]; track i) {
          <div class="post-card post-card--compact post-card--skeleton">
            <div class="post-card__body">
              <div class="post-card__author">
                <span class="placeholder avatar avatar--sm"></span
                ><span class="placeholder col-5"></span>
              </div>
              <span class="placeholder col-11 post-card__title"></span>
            </div>
            <span class="post-card__thumb placeholder"></span>
          </div>
        }
      </section>
    }

    @if (categories().length) {
      <section class="aside-section" aria-labelledby="categoriesHeading">
        <h2 class="aside-section__title" id="categoriesHeading">
          {{ 'post.categories' | translate }}
        </h2>
        <div class="category-chips category-chips--wrap">
          @for (category of categories(); track category.id) {
            <a
              class="category-chip"
              [routerLink]="['/categories', category.slug]"
              >{{ category.name }}
              <span class="category-chip__count">{{
                category.postCount
              }}</span></a
            >
          }
        </div>
      </section>
    }

    <!-- B6: link lấy từ GET /pages, trang bị ẩn thì không hiện (UC11) -->
    <nav class="aside-links" [attr.aria-label]="'footer.label' | translate">
      <a routerLink="/pages/about">{{ 'footer.about' | translate }}</a>
      <a routerLink="/pages/contact">{{ 'footer.contact' | translate }}</a>
      <a routerLink="/pages/privacy">{{ 'footer.privacy' | translate }}</a>
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicAsideComponent {
  private readonly publicApi = inject(PublicService);
  private readonly language = inject(LanguageService);

  /** Khối "Danh mục": danh sách màn đã tải (theo ngôn ngữ đang chọn); rỗng thì ẩn khối */
  readonly categories = input<PublicCategory[]>([]);

  /** "Đọc nhiều nhất": `null` khi đang tải (skeleton), đổi ngôn ngữ thì tải lại */
  readonly popular = toSignal(
    toObservable(this.language.current).pipe(
      switchMap(() =>
        this.publicApi.popular().pipe(
          map((posts): PostCard[] | null => posts),
          catchError(() => of<PostCard[]>([])),
          startWith(null),
        ),
      ),
    ),
    { initialValue: null },
  );
}
