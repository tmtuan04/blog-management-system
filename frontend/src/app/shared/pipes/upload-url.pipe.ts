import { Pipe, PipeTransform } from '@angular/core';

/** URL đầy đủ (avatar OAuth), đường dẫn tuyệt đối, ảnh xem trước tạm (`blob:`, `data:`): giữ nguyên */
const KEEP_AS_IS = /^(?:[a-z][a-z\d+.-]*:|\/)/i;

/**
 * Đổi đường dẫn ảnh API trả (`uploads/images/<uuid>.webp`) thành URL hiển thị (`/uploads/images/<uuid>.webp`),
 * đi qua proxy `/uploads` khi dev, Nginx ở phase 5 (docs/phase-4-frontend.md mục 3.7).
 * `null` hoặc rỗng thì trả `null`: component tự hiện ảnh thay thế hoặc ẩn khối ảnh.
 *
 * @example <img [src]="post.thumbnail | uploadUrl" alt="">
 */
@Pipe({ name: 'uploadUrl' })
export class UploadUrlPipe implements PipeTransform {
  transform(path: string | null | undefined): string | null {
    if (!path) return null;
    return KEEP_AS_IS.test(path) ? path : `/${path}`;
  }
}
