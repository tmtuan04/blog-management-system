import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { ImageCropperComponent, OutputFormat } from 'ngx-image-cropper';

/** Tỉ lệ khung cắt: như ảnh trên thẻ bài viết và ảnh bìa (`aspect-ratio: 3 / 2`) */
export const CROP_ASPECT_RATIO = 3 / 2;
/** Ảnh cắt rộng hơn thì thu nhỏ về chiều rộng này (đủ cho ảnh bìa ở màn lớn, giữ file dưới 2MB) */
export const CROP_MAX_WIDTH = 1600;

/** Lý do đóng hộp mà không có ảnh: ảnh không đọc được (file hỏng, không phải ảnh thật) */
export const CROP_LOAD_FAILED = 'load-failed';

/** Định dạng ảnh cắt theo file gốc: PNG giữ nền trong suốt, WebP giữ WebP, còn lại JPEG */
function outputFormat(type: string): OutputFormat {
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  return 'jpeg';
}

/**
 * Hộp cắt ảnh thumbnail (khối `image-crop-dialog` của `html/admin/post-create.html`): khung giữ tỉ lệ 3:2,
 * cắt trên trình duyệt bằng `ngx-image-cropper`. Mở qua `ImageCropService.crop(file)`, không mở trực tiếp.
 *
 * Kết quả (`modal.close`): `File` đã cắt, cùng tên và định dạng với file gốc. Hủy: `dismiss()`.
 * Ảnh không đọc được: `dismiss(CROP_LOAD_FAILED)`.
 */
@Component({
  selector: 'app-image-crop-dialog',
  imports: [TranslatePipe, ImageCropperComponent],
  template: `
    <div class="modal-header border-0 pb-0">
      <h2 class="modal-title fs-5" id="imageCropTitle">
        {{ 'admin.post_form.crop_title' | translate }}
      </h2>
      <button
        type="button"
        class="btn-close"
        [attr.aria-label]="'common.close' | translate"
        (click)="modal.dismiss()"
      ></button>
    </div>
    <div class="modal-body">
      <p class="text-body-secondary small mb-3" id="imageCropHint">
        {{ 'admin.post_form.crop_hint' | translate }}
      </p>
      <div class="image-crop">
        <image-cropper
          [imageFile]="file() ?? undefined"
          [maintainAspectRatio]="true"
          [aspectRatio]="aspectRatio"
          [autoCrop]="false"
          output="blob"
          [format]="format()"
          [resizeToWidth]="maxWidth"
          [onlyScaleDown]="true"
          [imageQuality]="90"
          [imageAltText]="'admin.post_form.crop_image' | translate"
          [cropperFrameAriaLabel]="'admin.post_form.crop_frame' | translate"
          (cropperReady)="ready.set(true)"
          (loadImageFailed)="modal.dismiss(loadFailed)"
        />
      </div>
    </div>
    <div class="modal-footer border-0 pt-0">
      <button
        type="button"
        class="btn btn-outline-secondary"
        (click)="modal.dismiss()"
      >
        {{ 'common.cancel' | translate }}
      </button>
      <button
        type="button"
        class="btn btn-primary"
        [disabled]="!ready() || cropping()"
        (click)="apply()"
      >
        {{ 'admin.post_form.crop_apply' | translate }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageCropDialogComponent {
  protected readonly modal = inject(NgbActiveModal);
  protected readonly aspectRatio = CROP_ASPECT_RATIO;
  protected readonly maxWidth = CROP_MAX_WIDTH;
  protected readonly loadFailed = CROP_LOAD_FAILED;

  /** Ảnh người dùng vừa chọn, `ImageCropService` gán sau khi mở hộp */
  readonly file = signal<File | null>(null);
  protected readonly format = computed(() =>
    outputFormat(this.file()?.type ?? ''),
  );
  /** Ảnh đã nạp xong, khung cắt đã hiện */
  protected readonly ready = signal(false);
  protected readonly cropping = signal(false);

  private readonly cropper = viewChild(ImageCropperComponent);

  /** Cắt theo khung đang chọn rồi đóng hộp với file đã cắt */
  protected async apply(): Promise<void> {
    const source = this.file();
    const cropper = this.cropper();
    if (!source || !cropper) return;
    this.cropping.set(true);
    try {
      const result = await cropper.crop('blob');
      if (!result?.blob) {
        this.modal.dismiss(CROP_LOAD_FAILED);
        return;
      }
      this.modal.close(
        new File([result.blob], source.name, { type: result.blob.type }),
      );
    } finally {
      this.cropping.set(false);
    }
  }
}
