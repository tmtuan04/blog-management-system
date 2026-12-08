import { HttpEventType } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../shared/components/toast/toast.service';
import { ApiError } from '../api';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../testing/provide-api-testing';
import {
  IMAGE_MAX_BYTES,
  UploadEvent,
  UploadService,
  checkImageFile,
} from './upload.service';

function file(name: string, size = 10): File {
  return new File([new Uint8Array(size)], name);
}

describe('checkImageFile', () => {
  it.each(['a.jpg', 'a.JPEG', 'anh.chup.png', 'a.webp'])(
    '%s hợp lệ',
    (name) => {
      expect(checkImageFile(file(name))).toBeNull();
    },
  );

  it.each(['a.gif', 'a.svg', 'a.pdf', 'png', 'a.png.exe'])(
    '%s sai định dạng',
    (name) => expect(checkImageFile(file(name))).toBe('type'),
  );

  it('đúng 2MB vẫn nhận, quá 2MB thì báo size', () => {
    expect(checkImageFile(file('a.png', IMAGE_MAX_BYTES))).toBeNull();
    expect(checkImageFile(file('a.png', IMAGE_MAX_BYTES + 1))).toBe('size');
  });
});

describe('UploadService', () => {
  let service: UploadService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(UploadService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('gửi field file, báo tiến độ rồi trả đường dẫn ảnh', () => {
    const events: UploadEvent[] = [];
    const image = file('a.png');
    service.uploadImage(image).subscribe((event) => events.push(event));

    const req = backend.expectOne('/api/v1/uploads/images');
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('file')).toBe(image);
    req.event({ type: HttpEventType.UploadProgress, loaded: 30, total: 120 });
    req.flush(
      apiOk({
        path: 'uploads/images/a.webp',
        url: 'http://localhost:3000/uploads/images/a.webp',
      }),
      { status: 201, statusText: 'Created' },
    );

    expect(events).toEqual([
      { type: 'progress', percent: 25 },
      {
        type: 'done',
        image: {
          path: 'uploads/images/a.webp',
          url: 'http://localhost:3000/uploads/images/a.webp',
        },
      },
    ]);
  });

  it('lỗi 5xx: trả ApiError, không có toast (nơi gọi tự hiện lỗi)', () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'error');
    let error: ApiError | undefined;
    service.uploadImage(file('a.png')).subscribe({
      error: (err: ApiError) => (error = err),
    });

    backend
      .expectOne('/api/v1/uploads/images')
      .flush(apiFail('INTERNAL_ERROR'), {
        status: 500,
        statusText: 'Server Error',
      });

    expect(error?.status).toBe(500);
    expect(toast).not.toHaveBeenCalled();
  });
});
