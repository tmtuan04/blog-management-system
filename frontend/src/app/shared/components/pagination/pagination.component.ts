import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PageMeta } from '../../../core/api';

export type PageItem = number | 'gap';

/**
 * Các ô số trang: ít trang thì hiện hết, nhiều trang thì trang đầu, cuối, trang hiện tại ±1, chỗ trống là "…".
 * Luôn đủ 7 ô khi `totalPages > 7` để thanh phân trang không đổi độ rộng khi bấm.
 * @example pageItems(5, 10) → [1, 'gap', 4, 5, 6, 'gap', 10]
 */
export function pageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) return range(1, totalPages);
  if (page <= 4) return [...range(1, 5), 'gap', totalPages];
  if (page >= totalPages - 3)
    return [1, 'gap', ...range(totalPages - 4, totalPages)];
  return [1, 'gap', page - 1, page, page + 1, 'gap', totalPages];
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/**
 * Thanh phân trang (`.pagination-bar`): "Hiển thị 11–20 / 24" và các ô số trang. Ẩn khi chỉ có một trang.
 *
 * Mỗi ô là link đổi `?page=` trên URL, giữ nguyên bộ lọc khác (docs/phase-4-frontend.md mục 3.1);
 * trang 1 thì bỏ `page` khỏi URL. Màn đọc `page` từ query string rồi tải lại, nên tải lại trang và nút Back
 * giữ đúng trang. `pageChange` báo thêm khi màn cần làm gì đó lúc bấm (cuộn, focus).
 *
 * @example <app-pagination [meta]="meta()" />
 */
@Component({
  selector: 'app-pagination',
  imports: [RouterLink, TranslatePipe],
  template: `
    @if (meta(); as meta) {
      @if (meta.totalPages > 1) {
        <div class="pagination-bar">
          <p class="text-meta mb-0">
            <span>{{ 'common.pagination.showing' | translate }}</span>
            {{ from() }}–{{ to() }} / {{ meta.total }}
          </p>
          <nav [attr.aria-label]="'common.pagination.label' | translate">
            <ul class="pagination">
              <li class="page-item" [class.disabled]="meta.page <= 1">
                @if (meta.page <= 1) {
                  <span
                    class="page-link"
                    [attr.aria-label]="'common.pagination.previous' | translate"
                    ><i class="bi bi-chevron-left" aria-hidden="true"></i
                  ></span>
                } @else {
                  <a
                    class="page-link"
                    routerLink="."
                    [queryParams]="pageParam(meta.page - 1)"
                    queryParamsHandling="merge"
                    [attr.aria-label]="'common.pagination.previous' | translate"
                    (click)="pageChange.emit(meta.page - 1)"
                    ><i class="bi bi-chevron-left" aria-hidden="true"></i
                  ></a>
                }
              </li>
              @for (item of items(); track $index) {
                @if (item === 'gap') {
                  <li class="page-item disabled" aria-hidden="true">
                    <span class="page-link">…</span>
                  </li>
                } @else if (item === meta.page) {
                  <li class="page-item active" aria-current="page">
                    <span class="page-link">{{ item }}</span>
                  </li>
                } @else {
                  <li class="page-item">
                    <a
                      class="page-link"
                      routerLink="."
                      [queryParams]="pageParam(item)"
                      queryParamsHandling="merge"
                      (click)="pageChange.emit(item)"
                      >{{ item }}</a
                    >
                  </li>
                }
              }
              <li
                class="page-item"
                [class.disabled]="meta.page >= meta.totalPages"
              >
                @if (meta.page >= meta.totalPages) {
                  <span
                    class="page-link"
                    [attr.aria-label]="'common.pagination.next' | translate"
                    ><i class="bi bi-chevron-right" aria-hidden="true"></i
                  ></span>
                } @else {
                  <a
                    class="page-link"
                    routerLink="."
                    [queryParams]="pageParam(meta.page + 1)"
                    queryParamsHandling="merge"
                    [attr.aria-label]="'common.pagination.next' | translate"
                    (click)="pageChange.emit(meta.page + 1)"
                    ><i class="bi bi-chevron-right" aria-hidden="true"></i
                  ></a>
                }
              </li>
            </ul>
          </nav>
        </div>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationComponent {
  /** `meta` của response phân trang; `null` khi đang tải lần đầu thì không hiện gì */
  readonly meta = input.required<PageMeta | null>();
  readonly pageChange = output<number>();

  protected readonly items = computed(() => {
    const meta = this.meta();
    return meta ? pageItems(meta.page, meta.totalPages) : [];
  });
  protected readonly from = computed(() => {
    const meta = this.meta();
    return meta ? (meta.page - 1) * meta.limit + 1 : 0;
  });
  protected readonly to = computed(() => {
    const meta = this.meta();
    return meta ? Math.min(meta.page * meta.limit, meta.total) : 0;
  });

  protected pageParam(page: number): { page: number | null } {
    return { page: page === 1 ? null : page };
  }
}
