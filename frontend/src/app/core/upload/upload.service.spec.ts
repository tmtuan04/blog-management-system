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
  imageFileError,
  imageUploadFailure,
} from './upload.service';
import { registerAppLocales } from '../i18n/locale';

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

  it('loadImage: tải ảnh đã lưu (file tĩnh, không qua /api/v1) thành File cùng tên', async () => {
    let loaded: File | undefined;
    service.loadImage('uploads/images/abc.webp').subscribe((f) => (loaded = f));
    const req = backend.expectOne('/uploads/images/abc.webp');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob([new Uint8Array(6)], { type: 'image/webp' }));
    expect(loaded).toBeInstanceOf(File);
    expect(loaded?.name).toBe('abc.webp');
    expect(loaded?.type).toBe('image/webp');
    expect(loaded?.size).toBe(6);
  });

  it('loadImage lỗi: không có toast (nơi gọi tự báo lỗi)', () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'error');
    let failed = false;
    service
      .loadImage('uploads/images/mat.webp')
      .subscribe({ error: () => (failed = true) });
    backend
      .expectOne('/uploads/images/mat.webp')
      .flush(new Blob(), { status: 404, statusText: 'Not Found' });
    expect(failed).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('imageFileError, imageUploadFailure', () => {
  beforeAll(() => registerAppLocales());

  const apiError = (status: number, code: string): ApiError => ({
    status,
    code: code as ApiError['code'],
    message: code,
    errors: [],
  });

  it('sai đuôi: validation.image_type kèm tên file', () => {
    expect(imageFileError('type', file('a.gif'), 'vi')).toEqual({
      key: 'validation.image_type',
      params: { file: 'a.gif' },
    });
  });

  it('quá dung lượng: số MB theo ngôn ngữ', () => {
    const big = file('lon.png', IMAGE_MAX_BYTES * 1.25);
    expect(imageFileError('size', big, 'vi').params).toEqual({
      file: 'lon.png',
      size: '2,5MB',
    });
    expect(imageFileError('size', big, 'en').params?.['size']).toBe('2.5MB');
  });

  it('lỗi mạng, 5xx, lỗi lạ: admin.editor.upload_failed', () => {
    const png = file('a.png');
    expect(imageUploadFailure(apiError(0, 'NETWORK_ERROR'), png).key).toBe(
      'admin.editor.upload_failed',
    );
    expect(imageUploadFailure(apiError(503, 'INTERNAL_ERROR'), png).key).toBe(
      'admin.editor.upload_failed',
    );
    expect(imageUploadFailure(new Error('x'), png).key).toBe(
      'admin.editor.upload_failed',
    );
  });

  it('400 VALIDATION_ERROR: validation.image_type; mã khác: error.<mã>', () => {
    const png = file('a.png');
    expect(imageUploadFailure(apiError(400, 'VALIDATION_ERROR'), png)).toEqual({
      key: 'validation.image_type',
      params: { file: 'a.png' },
    });
    expect(imageUploadFailure(apiError(429, 'TOO_MANY_REQUESTS'), png)).toEqual(
      { key: 'error.too_many_requests' },
    );
  });
});
