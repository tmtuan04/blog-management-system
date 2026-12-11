import { ChangeDetectionStrategy, Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';
import { ApiError } from '../../../core/api';
import { LanguageService } from '../../../core/i18n/language.service';
import { registerAppLocales } from '../../../core/i18n/locale';
import {
  IMAGE_MAX_BYTES,
  UploadEvent,
  UploadService,
} from '../../../core/upload/upload.service';
import { CropResult, ImageCropService } from './image-crop.service';
import { ThumbUploadComponent } from './thumb-upload.component';

const uploadImage = vi.fn();
const loadImage = vi.fn();
/** Mặc định: bấm "Dùng ảnh này" mà không đổi khung, ảnh cắt là chính file đã chọn */
const crop = vi.fn<(file: File) => Promise<CropResult>>();

@Component({
  imports: [ReactiveFormsModule, ThumbUploadComponent],
  template: `
    <span id="thumbLabel">Ảnh thumbnail</span>
    <app-thumb-upload
      [formControl]="control"
      inputId="postThumbnail"
      labelledBy="thumbLabel"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
  readonly control = new FormControl<string | null>(null);
  readonly thumb = viewChild.required(ThumbUploadComponent);
}

describe('ThumbUploadComponent', () => {
  beforeAll(() => registerAppLocales());

  beforeEach(() => {
    uploadImage.mockReset();
    loadImage.mockReset();
    crop.mockReset();
    crop.mockImplementation((file) =>
      Promise.resolve({ status: 'cropped', file }),
    );
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: UploadService, useValue: { uploadImage, loadImage } },
        { provide: ImageCropService, useValue: { crop } },
        { provide: LanguageService, useValue: { uiLang: () => 'vi' } },
      ],
    });
  });

  async function setup(value: string | null = null) {
    const fixture = TestBed.createComponent(HostComponent);
    const host = fixture.componentInstance;
    host.control.setValue(value);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const fileInput =
      root.querySelector<HTMLInputElement>('input[type="file"]')!;
    const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);

    /** Chọn file như trong hộp chọn file */
    const choose = async (file: File) => {
      Object.defineProperty(fileInput, 'files', {
        value: [file],
        configurable: true,
      });
      fileInput.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const errorText = () => q('[role="alert"]')?.textContent?.trim() ?? null;
    return { fixture, host, root, fileInput, q, choose, errorText };
  }

  /** upload trả Subject để test điều khiển tiến độ và kết quả */
  function uploadReturnsSubject(): Subject<UploadEvent> {
    const subject = new Subject<UploadEvent>();
    uploadImage.mockReturnValue(subject);
    return subject;
  }

  const png = (name = 'anh.png', size = 10) =>
    new File([new Uint8Array(size)], name, { type: 'image/png' });

  /** Nút "Cắt lại" trong khung xem trước */
  const recropButton = (
    q: <T extends HTMLElement = HTMLElement>(selector: string) => T | null,
  ) =>
    Array.from(
      q('.thumb-upload__actions')?.querySelectorAll('button') ?? [],
    ).find((b) => b.textContent?.includes('thumbnail_recrop'));

  const apiError = (status: number, code: string): ApiError => ({
    status,
    code: code as ApiError['code'],
    message: code,
    errors: [],
  });

  it('chưa có ảnh: khung kéo thả là label của input, input nằm ngay trước khung', async () => {
    const { q, fileInput } = await setup();
    const drop = q('.thumb-upload__drop')!;
    expect(drop.getAttribute('for')).toBe('postThumbnail');
    expect(fileInput.id).toBe('postThumbnail');
    expect(fileInput.nextElementSibling).toBe(drop);
    expect(fileInput.getAttribute('aria-labelledby')).toBe('thumbLabel');
    expect(fileInput.accept).toContain('image/webp');
    expect(q('.thumb-upload__title')?.textContent).toContain(
      'admin.post_form.thumbnail_drop',
    );
    expect(q('.thumb-upload__preview')).toBeNull();
  });

  it('có ảnh: xem trước qua /uploads, nút Đổi ảnh là label của input', async () => {
    const { q } = await setup('uploads/images/a.webp');
    expect(q<HTMLImageElement>('.thumb-upload__preview img')?.src).toContain(
      '/uploads/images/a.webp',
    );
    expect(q('.thumb-upload__actions label')?.getAttribute('for')).toBe(
      'postThumbnail',
    );
    expect(q('.thumb-upload__drop')).toBeNull();
  });

  it('Xóa ảnh: giá trị null, về khung kéo thả, ô đã chạm', async () => {
    const { fixture, host, q } = await setup('uploads/images/a.webp');
    q<HTMLButtonElement>(
      'button[aria-label="admin.post_form.thumbnail_remove"]',
    )!.click();
    await fixture.whenStable();
    expect(host.control.value).toBeNull();
    expect(host.control.touched).toBe(true);
    expect(q('.thumb-upload__drop')).not.toBeNull();
  });

  it('sai định dạng: lỗi dưới khung, khung đỏ, không gửi', async () => {
    const { fileInput, q, choose, errorText } = await setup();
    await choose(png('anh.gif'));
    expect(crop).not.toHaveBeenCalled();
    expect(uploadImage).not.toHaveBeenCalled();
    expect(errorText()).toBe('validation.image_type');
    expect(q('.thumb-upload__drop')?.classList).toContain('is-invalid');
    expect(fileInput.getAttribute('aria-invalid')).toBe('true');
    expect(fileInput.getAttribute('aria-describedby')).toBe(
      'postThumbnail-error',
    );
    expect(q('#postThumbnail-error')).not.toBeNull();
  });

  it('quá 2MB: lỗi có tên file và dung lượng theo ngôn ngữ', async () => {
    const { choose, errorText } = await setup();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('vi', {
      validation: { image_too_large: '{{file}} nặng {{size}}' },
    });
    translate.use('vi');
    await choose(png('lon.png', IMAGE_MAX_BYTES * 1.25));
    expect(crop).not.toHaveBeenCalled();
    expect(uploadImage).not.toHaveBeenCalled();
    expect(errorText()).toBe('lon.png nặng 2,5MB');
  });

  it('đang tải: tiến độ, khóa chọn ảnh, uploading(); xong thì ghi đường dẫn vào form', async () => {
    const { fixture, host, fileInput, q, choose } = await setup();
    const upload = uploadReturnsSubject();
    const file = png();
    await choose(file);

    expect(uploadImage).toHaveBeenCalledWith(file);
    expect(host.thumb().uploading()).toBe(true);
    expect(fileInput.disabled).toBe(true);

    upload.next({ type: 'progress', percent: 40 });
    await fixture.whenStable();
    expect(q('[role="status"]')?.textContent).toContain('40%');
    expect(q('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40');
    expect(host.control.value).toBeNull();

    upload.next({
      type: 'done',
      image: { path: 'uploads/images/b.png', url: 'http://x/b.png' },
    });
    upload.complete();
    await fixture.whenStable();
    expect(host.control.value).toBe('uploads/images/b.png');
    expect(host.control.touched).toBe(true);
    expect(host.thumb().uploading()).toBe(false);
    expect(fileInput.disabled).toBe(false);
    expect(q('[role="status"]')).toBeNull();
    expect(q('.thumb-upload__preview img')).not.toBeNull();
  });

  it('lỗi mạng: câu upload_failed, giữ ảnh cũ', async () => {
    const { fixture, host, choose, errorText } = await setup(
      'uploads/images/a.webp',
    );
    const upload = uploadReturnsSubject();
    await choose(png());
    upload.error(apiError(0, 'NETWORK_ERROR'));
    await fixture.whenStable();
    expect(errorText()).toBe('admin.editor.upload_failed');
    expect(host.control.value).toBe('uploads/images/a.webp');
    expect(host.thumb().uploading()).toBe(false);
  });

  it('backend thấy nội dung không phải ảnh (400): câu image_type', async () => {
    const { fixture, choose, errorText } = await setup();
    const upload = uploadReturnsSubject();
    await choose(png());
    upload.error(apiError(400, 'VALIDATION_ERROR'));
    await fixture.whenStable();
    expect(errorText()).toBe('validation.image_type');
  });

  it('kéo thả file vào khung: upload như khi chọn', async () => {
    const { fixture, q } = await setup();
    uploadReturnsSubject();
    const file = png();
    const drop = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } });
    q('.thumb-upload__drop')!.dispatchEvent(drop);
    await fixture.whenStable();
    expect(drop.defaultPrevented).toBe(true);
    expect(uploadImage).toHaveBeenCalledWith(file);
  });

  it('chọn ảnh hợp lệ thì xóa lỗi cũ', async () => {
    const { choose, errorText } = await setup();
    await choose(png('anh.gif'));
    expect(errorText()).not.toBeNull();
    uploadReturnsSubject();
    await choose(png());
    expect(errorText()).toBeNull();
  });

  it('form khóa: không chọn, không xóa được ảnh', async () => {
    const { fixture, host, fileInput, q } = await setup(
      'uploads/images/a.webp',
    );
    host.control.disable();
    await fixture.whenStable();
    expect(fileInput.disabled).toBe(true);
    expect(
      q<HTMLButtonElement>(
        'button[aria-label="admin.post_form.thumbnail_remove"]',
      )?.disabled,
    ).toBe(true);
    expect(q('.thumb-upload__actions label')?.classList).toContain('disabled');
    expect(recropButton(q)?.disabled).toBe(true);
  });

  it('chọn ảnh hợp lệ: mở hộp cắt với file đó, tải lên ảnh đã cắt', async () => {
    const { host, choose } = await setup();
    uploadReturnsSubject();
    const original = png('goc.png', 500);
    const cropped = png('goc.png', 120);
    crop.mockResolvedValue({ status: 'cropped', file: cropped });
    await choose(original);
    expect(crop).toHaveBeenCalledWith(original);
    expect(uploadImage).toHaveBeenCalledWith(cropped);
    expect(host.thumb().uploading()).toBe(true);
  });

  it('hủy cắt ảnh: không gửi, giữ ảnh cũ, không lỗi', async () => {
    const { host, q, choose, errorText } = await setup('uploads/images/a.webp');
    crop.mockResolvedValue({ status: 'cancelled' });
    await choose(png());
    expect(uploadImage).not.toHaveBeenCalled();
    expect(host.control.value).toBe('uploads/images/a.webp');
    expect(errorText()).toBeNull();
    expect(q('.thumb-upload__preview img')).not.toBeNull();
  });

  it('ảnh không đọc được (file hỏng): câu image_type, không gửi', async () => {
    const { choose, errorText } = await setup();
    crop.mockResolvedValue({ status: 'unreadable' });
    await choose(png('hong.png'));
    expect(uploadImage).not.toHaveBeenCalled();
    expect(errorText()).toBe('validation.image_type');
  });

  it('ảnh đã cắt vẫn quá 2MB: báo lỗi dung lượng, không gửi', async () => {
    const { choose, errorText } = await setup();
    crop.mockResolvedValue({
      status: 'cropped',
      file: png('anh.png', IMAGE_MAX_BYTES + 1),
    });
    await choose(png());
    expect(uploadImage).not.toHaveBeenCalled();
    expect(errorText()).toBe('validation.image_too_large');
  });

  it('màn đóng khi hộp cắt còn mở: không gửi', async () => {
    const { fixture, choose } = await setup();
    let finish!: (result: CropResult) => void;
    crop.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await choose(png());
    fixture.destroy();
    finish({ status: 'cropped', file: png() });
    await Promise.resolve();
    expect(uploadImage).not.toHaveBeenCalled();
  });
  describe('Cắt lại', () => {
    it('có ảnh: nút Cắt lại nằm giữa Đổi ảnh và Xóa ảnh', async () => {
      const { q } = await setup('uploads/images/a.webp');
      const actions = Array.from(q('.thumb-upload__actions')!.children);
      expect(actions.map((el) => el.textContent?.trim())).toEqual([
        'admin.post_form.thumbnail_change',
        'admin.post_form.thumbnail_recrop',
        '',
      ]);
      expect(recropButton(q)?.type).toBe('button');
    });

    it('lấy ảnh đang dùng về, mở hộp cắt với file đó, tải ảnh cắt lên thành ảnh mới', async () => {
      const { fixture, host, q } = await setup('uploads/images/a.webp');
      const current = new Subject<File>();
      loadImage.mockReturnValue(current);
      const upload = uploadReturnsSubject();
      recropButton(q)!.click();
      await fixture.whenStable();
      expect(loadImage).toHaveBeenCalledWith('uploads/images/a.webp');
      // Đang lấy ảnh: khóa các nút
      expect(recropButton(q)?.disabled).toBe(true);

      const file = new File([new Uint8Array(8)], 'a.webp', {
        type: 'image/webp',
      });
      current.next(file);
      current.complete();
      await fixture.whenStable();
      expect(crop).toHaveBeenCalledWith(file);
      expect(uploadImage).toHaveBeenCalledWith(file);

      upload.next({
        type: 'done',
        image: { path: 'uploads/images/b.webp', url: 'http://x/b.webp' },
      });
      upload.complete();
      await fixture.whenStable();
      expect(host.control.value).toBe('uploads/images/b.webp');
      expect(host.control.touched).toBe(true);
    });

    it('hủy trong hộp cắt: giữ ảnh cũ, không tải lên', async () => {
      const { fixture, host, q, errorText } = await setup(
        'uploads/images/a.webp',
      );
      loadImage.mockReturnValue(of(png('a.png')));
      crop.mockResolvedValue({ status: 'cancelled' });
      recropButton(q)!.click();
      await fixture.whenStable();
      expect(crop).toHaveBeenCalled();
      expect(uploadImage).not.toHaveBeenCalled();
      expect(host.control.value).toBe('uploads/images/a.webp');
      expect(errorText()).toBeNull();
      expect(recropButton(q)?.disabled).toBe(false);
    });

    it('không lấy được ảnh (file đã mất, lỗi mạng): báo dưới khung, giữ ảnh cũ', async () => {
      const { fixture, host, q, errorText } = await setup(
        'uploads/images/mat.webp',
      );
      loadImage.mockReturnValue(throwError(() => new Error('404')));
      recropButton(q)!.click();
      await fixture.whenStable();
      expect(crop).not.toHaveBeenCalled();
      expect(errorText()).toBe('admin.post_form.thumbnail_load_failed');
      expect(host.control.value).toBe('uploads/images/mat.webp');
      expect(recropButton(q)?.disabled).toBe(false);
    });
  });
});
