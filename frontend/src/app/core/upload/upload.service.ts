import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, filter, map } from 'rxjs';
import { ApiResponse, skipErrorToast } from '../api';

/** `POST /uploads/images` trả về (phase 3 mục 3.6) */
export interface UploadedImage {
  /** Lưu vào bài: `uploads/images/<uuid>.webp`. Hiện bằng pipe `uploadUrl` */
  path: string;
  /** URL đầy đủ theo host của request */
  url: string;
}

/** Tiến độ upload: `progress` (0-100) trong lúc gửi, `done` khi xong */
export type UploadEvent =
  | { type: 'progress'; percent: number }
  | { type: 'done'; image: UploadedImage };

/** Đuôi file backend nhận (kiểm tra cả MIME thật trong nội dung file) */
export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
/** Giá trị `accept` cho `<input type="file">` */
export const IMAGE_ACCEPT =
  '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
/** 2MB, như `UPLOAD_MAX_SIZE` mặc định của backend */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/** Lỗi phát hiện ở frontend, trước khi gửi */
export type ImageFileError = 'type' | 'size';

/** Kiểm tra đuôi và dung lượng trước khi gửi, để không tốn một lần upload chắc chắn bị từ chối */
export function checkImageFile(file: File): ImageFileError | null {
  const dot = file.name.lastIndexOf('.');
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
  if (!(IMAGE_EXTENSIONS as readonly string[]).includes(extension)) {
    return 'type';
  }
  return file.size > IMAGE_MAX_BYTES ? 'size' : null;
}

/**
 * Upload ảnh dùng chung: ảnh trong rich text editor (A4), thumbnail (A5).
 * Không có toast lỗi mạng / 5xx của errorInterceptor: nơi gọi tự hiện lỗi cạnh chỗ chọn ảnh.
 */
@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly http = inject(HttpClient);

  uploadImage(file: File): Observable<UploadEvent> {
    const body = new FormData();
    body.append('file', file);
    return this.http
      .post<ApiResponse<UploadedImage>>('/uploads/images', body, {
        reportProgress: true,
        observe: 'events',
        context: skipErrorToast(),
      })
      .pipe(
        map((event): UploadEvent | null => {
          if (event.type === HttpEventType.UploadProgress) {
            const percent = event.total
              ? Math.round((event.loaded / event.total) * 100)
              : 0;
            return { type: 'progress', percent };
          }
          if (event.type === HttpEventType.Response && event.body) {
            return { type: 'done', image: event.body.data };
          }
          return null;
        }),
        filter((event): event is UploadEvent => event !== null),
      );
  }
}
