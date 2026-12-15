import {
  ChangeDetectionStrategy,
  Component,
  forwardRef,
  input,
  output,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { provideTranslateService } from '@ngx-translate/core';
import { ImageCropperComponent } from 'ngx-image-cropper';
import {
  CROP_ASPECT_RATIO,
  CROP_LOAD_FAILED,
  CROP_MAX_WIDTH,
  ImageCropDialogComponent,
} from './image-crop-dialog.component';

/**
 * Thay `<image-cropper>` thật (cần canvas, jsdom không có). Đăng ký dưới token `ImageCropperComponent`
 * để `viewChild(ImageCropperComponent)` của hộp vẫn tìm thấy.
 */
@Component({
  // Phải trùng selector của thư viện để đứng thay đúng chỗ trong template của hộp
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'image-cropper',
  template: '',
  providers: [
    {
      provide: ImageCropperComponent,
      useExisting: forwardRef(() => FakeCropperComponent),
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FakeCropperComponent {
  readonly imageFile = input<File>();
  readonly maintainAspectRatio = input<boolean>();
  readonly aspectRatio = input<number>();
  readonly autoCrop = input<boolean>();
  readonly output = input<string>();
  readonly format = input<string>();
  readonly resizeToWidth = input<number>();
  readonly onlyScaleDown = input<boolean>();
  readonly imageQuality = input<number>();
  readonly imageAltText = input<string>();
  readonly cropperFrameAriaLabel = input<string>();
  readonly cropperReady = output<unknown>();
  readonly loadImageFailed = output<void>();
  readonly crop = vi.fn();
}

describe('ImageCropDialogComponent', () => {
  const close = vi.fn();
  const dismiss = vi.fn();

  beforeEach(() => {
    close.mockReset();
    dismiss.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: NgbActiveModal, useValue: { close, dismiss } },
      ],
    });
    TestBed.overrideComponent(ImageCropDialogComponent, {
      remove: { imports: [ImageCropperComponent] },
      add: { imports: [FakeCropperComponent] },
    });
  });

  async function setup(file: File) {
    const fixture = TestBed.createComponent(ImageCropDialogComponent);
    fixture.componentInstance.file.set(file);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const cropper = fixture.debugElement.query(
      By.directive(FakeCropperComponent),
    ).componentInstance as FakeCropperComponent;
    const buttons = Array.from(
      root.querySelectorAll<HTMLButtonElement>('.modal-footer button'),
    );
    const [cancel, apply] = buttons;
    return { fixture, root, cropper, cancel, apply };
  }

  const file = (name: string, type: string) =>
    new File([new Uint8Array(10)], name, { type });

  it('khung 3:2, thu nhỏ về 1600px, trả blob, ảnh và khung có nhãn', async () => {
    const png = file('anh.png', 'image/png');
    const { root, cropper } = await setup(png);
    expect(cropper.imageFile()).toBe(png);
    expect(cropper.maintainAspectRatio()).toBe(true);
    expect(cropper.aspectRatio()).toBe(CROP_ASPECT_RATIO);
    expect(cropper.autoCrop()).toBe(false);
    expect(cropper.output()).toBe('blob');
    expect(cropper.resizeToWidth()).toBe(CROP_MAX_WIDTH);
    expect(cropper.onlyScaleDown()).toBe(true);
    expect(cropper.imageAltText()).toBe('admin.post_form.crop_image');
    expect(cropper.cropperFrameAriaLabel()).toBe('admin.post_form.crop_frame');
    expect(root.querySelector('#imageCropTitle')?.textContent).toContain(
      'admin.post_form.crop_title',
    );
    expect(root.querySelector('#imageCropHint')?.textContent).toContain(
      'admin.post_form.crop_hint',
    );
    expect(root.querySelector('.image-crop image-cropper')).not.toBeNull();
  });

  it.each([
    ['image/png', 'png'],
    ['image/webp', 'webp'],
    ['image/jpeg', 'jpeg'],
  ])('ảnh %s cắt ra định dạng %s', async (type, format) => {
    const { cropper } = await setup(file('anh', type));
    expect(cropper.format()).toBe(format);
  });

  it('"Dùng ảnh này" khóa cho tới khi khung cắt hiện', async () => {
    const { fixture, cropper, apply } = await setup(
      file('anh.jpg', 'image/jpeg'),
    );
    expect(apply.disabled).toBe(true);
    cropper.cropperReady.emit({});
    await fixture.whenStable();
    expect(apply.disabled).toBe(false);
  });

  it('"Dùng ảnh này": đóng hộp với File đã cắt, giữ tên file gốc', async () => {
    const { fixture, cropper, apply } = await setup(
      file('bien.webp', 'image/webp'),
    );
    cropper.cropperReady.emit({});
    await fixture.whenStable();
    const blob = new Blob([new Uint8Array(4)], { type: 'image/webp' });
    cropper.crop.mockResolvedValue({ blob });
    apply.click();
    await fixture.whenStable();
    expect(cropper.crop).toHaveBeenCalledWith('blob');
    expect(close).toHaveBeenCalledTimes(1);
    const cropped = close.mock.calls[0][0] as File;
    expect(cropped).toBeInstanceOf(File);
    expect(cropped.name).toBe('bien.webp');
    expect(cropped.type).toBe('image/webp');
    expect(cropped.size).toBe(4);
  });

  it('cắt không ra ảnh: đóng hộp như ảnh không đọc được', async () => {
    const { fixture, cropper, apply } = await setup(
      file('anh.png', 'image/png'),
    );
    cropper.cropperReady.emit({});
    await fixture.whenStable();
    cropper.crop.mockReturnValue(null);
    apply.click();
    await fixture.whenStable();
    expect(close).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith(CROP_LOAD_FAILED);
  });

  it('ảnh không đọc được: đóng hộp với lý do load-failed', async () => {
    const { cropper } = await setup(file('hong.png', 'image/png'));
    cropper.loadImageFailed.emit();
    expect(dismiss).toHaveBeenCalledWith(CROP_LOAD_FAILED);
  });

  it('Hủy và nút đóng: dismiss không lý do', async () => {
    const { root, cancel } = await setup(file('anh.png', 'image/png'));
    cancel.click();
    root.querySelector<HTMLButtonElement>('.btn-close')!.click();
    expect(dismiss).toHaveBeenCalledTimes(2);
    expect(dismiss).toHaveBeenNthCalledWith(1);
    expect(dismiss).toHaveBeenNthCalledWith(2);
  });
});
