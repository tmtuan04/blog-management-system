import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { isClientError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { LocalDatePipe } from '../../../shared/pipes/local-date.pipe';
import { AdminPageListItem } from './admin-pages.models';
import { AdminPagesService } from './admin-pages.service';

/**
 * Danh sách trang tĩnh `/admin/pages` (UC18, B6), markup theo `html/admin/pages.html`. Danh sách cố định do seeder
 * tạo: không phân trang, không tìm kiếm, không thêm hay xóa. Tên trang theo ngôn ngữ mặc định nên đổi ngôn ngữ
 * giao diện không phải tải lại.
 */
@Component({
  selector: 'app-pages-page',
  imports: [RouterLink, TranslatePipe, LocalDatePipe],
  templateUrl: './pages-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagesPageComponent {
  private readonly toast = inject(ToastService);

  readonly skeletonRows = [1, 2, 3];
  readonly loading = signal(true);
  readonly items = signal<AdminPageListItem[]>([]);

  constructor() {
    inject(AdminPagesService)
      .list()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (pages) => {
          this.items.set(pages);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          // Lỗi mạng, 5xx: errorInterceptor đã hiện toast
          if (isClientError(err)) this.toast.error(errorKey(err.code));
        },
      });
  }
}
