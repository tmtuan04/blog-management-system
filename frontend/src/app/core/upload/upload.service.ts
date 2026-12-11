import { formatNumber } from '@angular/common';
import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, filter, map } from 'rxjs';
import { ApiResponse, isApiError, skipErrorToast, staticFile } from '../api';
import { errorKey } from '../i18n/error-key';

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

/** Câu lỗi chọn / tải ảnh (key dịch + tham số), hiện dưới chỗ chọn ảnh */
export interface ImageUploadError {
  readonly key: string;
  readonly params?: Record<string, unknown>;
}

/**
 * Câu lỗi cho kết quả `checkImageFile()`. `locale` để viết dung lượng theo ngôn ngữ (`LanguageService.uiLang()`):
 * `5,8MB` (vi), `5.8MB` (en).
 */
export function imageFileError(
  problem: ImageFileError,
  file: File,
  locale: string,
): ImageUploadError {
  if (problem === 'type') {
    return { key: 'validation.image_type', params: { file: file.name } };
  }
  const size = `${formatNumber(file.size / 1024 / 1024, locale, '1.0-1')}MB`;
  return {
    key: 'validation.image_too_large',
    params: { file: file.name, size },
  };
}

/** Câu lỗi khi `uploadImage()` thất bại (không có toast vì `skipErrorToast`) */
export function imageUploadFailure(err: unknown, file: File): ImageUploadError {
  // Lỗi mạng, 5xx, lỗi lạ
  if (!isApiError(err) || err.status === 0 || err.status >= 500) {
    return { key: 'admin.editor.upload_failed' };
  }
  // Đuôi đúng nhưng nội dung không phải ảnh đó (backend đọc MIME thật): backend chỉ có message tiếng Việt (Q5)
  if (err.code === 'VALIDATION_ERROR') {
    return { key: 'validation.image_type', params: { file: file.name } };
  }
  return { key: errorKey(err.code) };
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

  /**
   * Tải ảnh đã lưu (`uploads/images/<uuid>.webp`) về thành `File`, để cắt lại ảnh đang dùng.
   * Là file tĩnh (`staticFile()`), không qua API: không thêm `/api/v1`, không có toast lỗi, nơi gọi tự báo lỗi.
   */
  loadImage(path: string): Observable<File> {
    const url = path.startsWith('/') ? path : `/${path}`;
    const name = url.slice(url.lastIndexOf('/') + 1);
    return this.http
      .get(url, { responseType: 'blob', context: staticFile() })
      .pipe(map((blob) => new File([blob], name, { type: blob.type })));
  }
}
