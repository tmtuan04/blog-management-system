import { CanDeactivateFn } from '@angular/router';
import type { PostEditPageComponent } from './post-edit-page.component';

/**
 * Rời `/admin/posts/:id/edit` khi còn thay đổi chưa lưu thì hỏi lại (docs/phase-4-frontend.md mục 4.3).
 * Đóng hoặc tải lại tab trình duyệt do `beforeunload` của màn xử lý.
 */
export const postEditLeaveGuard: CanDeactivateFn<PostEditPageComponent> = (
  page,
) => page.confirmLeave();
