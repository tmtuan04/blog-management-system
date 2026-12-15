import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import {
  CROP_LOAD_FAILED,
  ImageCropDialogComponent,
} from './image-crop-dialog.component';
import { ImageCropService } from './image-crop.service';

describe('ImageCropService', () => {
  const open = vi.fn();

  beforeEach(() => {
    open.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: NgbModal, useValue: { open } }],
    });
  });

  /** Hộp giả: `result` do test quyết định */
  function modalReturns(result: Promise<unknown>) {
    const componentInstance = { file: signal<File | null>(null) };
    open.mockReturnValue({ componentInstance, result });
    return componentInstance;
  }

  const png = new File([new Uint8Array(10)], 'anh.png', { type: 'image/png' });

  it('mở hộp cắt ảnh có nhãn, không đóng khi bấm ra ngoài, gán file vào hộp', async () => {
    const dialog = modalReturns(Promise.resolve(png));
    await TestBed.inject(ImageCropService).crop(png);
    expect(open).toHaveBeenCalledWith(
      ImageCropDialogComponent,
      expect.objectContaining({
        centered: true,
        size: 'lg',
        ariaLabelledBy: 'imageCropTitle',
        ariaDescribedBy: 'imageCropHint',
        backdrop: 'static',
      }),
    );
    expect(dialog.file()).toBe(png);
  });

  it('đóng với file: cropped', async () => {
    const cropped = new File([new Uint8Array(4)], 'anh.png');
    modalReturns(Promise.resolve(cropped));
    await expect(TestBed.inject(ImageCropService).crop(png)).resolves.toEqual({
      status: 'cropped',
      file: cropped,
    });
  });

  it('hủy, Esc: cancelled', async () => {
    modalReturns(Promise.reject(0));
    await expect(TestBed.inject(ImageCropService).crop(png)).resolves.toEqual({
      status: 'cancelled',
    });
  });

  it('ảnh không đọc được: unreadable', async () => {
    modalReturns(Promise.reject(CROP_LOAD_FAILED));
    await expect(TestBed.inject(ImageCropService).crop(png)).resolves.toEqual({
      status: 'unreadable',
    });
  });
});
