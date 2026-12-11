import { Injectable, inject } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import {
  CROP_LOAD_FAILED,
  ImageCropDialogComponent,
} from './image-crop-dialog.component';

/** Kết quả cắt ảnh: file đã cắt, người dùng hủy, hoặc ảnh không đọc được */
export type CropResult =
  | { status: 'cropped'; file: File }
  | { status: 'cancelled' }
  | { status: 'unreadable' };

/**
 * Mở hộp cắt ảnh 3:2 (`ImageCropDialogComponent`) cho một file ảnh và chờ người dùng xong.
 * Tách khỏi `thumb-upload` để component đó không phụ thuộc thẳng vào `NgbModal` (test thay service này).
 */
@Injectable({ providedIn: 'root' })
export class ImageCropService {
  private readonly modals = inject(NgbModal);

  async crop(file: File): Promise<CropResult> {
    const ref = this.modals.open(ImageCropDialogComponent, {
      centered: true,
      size: 'lg',
      ariaLabelledBy: 'imageCropTitle',
      ariaDescribedBy: 'imageCropHint',
      // Bấm ra ngoài không đóng: tránh mất khung vừa chỉnh. Esc và nút Hủy vẫn đóng
      backdrop: 'static',
    });
    (ref.componentInstance as ImageCropDialogComponent).file.set(file);
    try {
      const cropped = (await ref.result) as File;
      return { status: 'cropped', file: cropped };
    } catch (reason) {
      return reason === CROP_LOAD_FAILED
        ? { status: 'unreadable' }
        : { status: 'cancelled' };
    }
  }
}
