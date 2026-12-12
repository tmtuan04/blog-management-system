import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';

/** Danh mục cần báo "không thể xóa": tên hiện đậm và số bài đang dùng */
export interface CategoryInUse {
  name: string;
  postCount: number;
}

/**
 * Khối `category-in-use-dialog` của `html/admin/categories.html`: danh mục còn bài viết thì không xóa được
 * (UC15), chỉ gợi ý chuyển bài sang danh mục khác. Mở bằng `NgbModal`, truyền dữ liệu qua `category.set(...)`.
 */
@Component({
  selector: 'app-category-in-use-modal',
  imports: [TranslatePipe],
  template: `
    @let c = category();
    <div class="modal-header border-0 pb-0">
      <h2 class="modal-title fs-5" id="categoryInUseTitle">
        {{ 'admin.categories.in_use_title' | translate }}
      </h2>
      <button
        type="button"
        class="btn-close"
        [attr.aria-label]="'common.close' | translate"
        (click)="modal.dismiss()"
      ></button>
    </div>
    <div class="modal-body">
      <p class="fw-semibold mb-2">{{ c?.name }}</p>
      <p class="text-body-secondary mb-0">
        {{
          'admin.categories.in_use_text' | translate: { count: c?.postCount }
        }}
      </p>
    </div>
    <div class="modal-footer border-0 pt-0">
      <button type="button" class="btn btn-primary" (click)="modal.close()">
        {{ 'common.understood' | translate }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryInUseModalComponent {
  protected readonly modal = inject(NgbActiveModal);
  readonly category = signal<CategoryInUse | null>(null);
}
