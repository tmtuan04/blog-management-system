import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { LanguageService } from '../../../core/i18n/language.service';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminLanguage } from './admin-languages.models';
import {
  LanguageFormModalComponent,
  languageCode,
} from './language-form-modal.component';
import { FormControl } from '@angular/forms';
import { signal } from '@angular/core';

const english: AdminLanguage = {
  id: 2,
  code: 'en',
  name: 'English',
  isDefault: false,
  isActive: true,
  postTranslationCount: 6,
};

describe('languageCode', () => {
  it.each(['fr', 'ja'])('%s hợp lệ', (value) => {
    expect(languageCode(new FormControl(value))).toBeNull();
  });
  it.each(['FR', 'f', 'fra', 'f1', 'f r'])('%s sai định dạng', (value) => {
    expect(languageCode(new FormControl(value))).toEqual({ pattern: true });
  });
  it('rỗng thì để required báo', () => {
    expect(languageCode(new FormControl(''))).toBeNull();
  });
});

describe('LanguageFormModalComponent', () => {
  let fixture: ComponentFixture<LanguageFormModalComponent>;
  let backend: HttpTestingController;
  const close = vi.fn();

  beforeEach(() => {
    close.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        { provide: NgbActiveModal, useValue: { close, dismiss: vi.fn() } },
        {
          provide: LanguageService,
          // `current` cho languageInterceptor (Accept-Language)
          useValue: {
            current: () => 'vi',
            defaultLanguage: signal({ name: 'Tiếng Việt' }),
          },
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LanguageFormModalComponent);
  });

  afterEach(() => backend.verify());

  const root = () => fixture.nativeElement as HTMLElement;
  const input = (id: string) =>
    root().querySelector<HTMLInputElement>(`#${id}`)!;

  function type(id: string, value: string): void {
    const el = input(id);
    el.value = value;
    el.dispatchEvent(new Event('input'));
  }

  function submit(): void {
    root()
      .querySelector<HTMLFormElement>('form')!
      .dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('thêm: form trống bấm Lưu thì báo lỗi hai ô, không gọi API', () => {
    fixture.componentInstance.open(null);
    fixture.detectChanges();
    submit();

    expect(root().querySelectorAll('.invalid-feedback')).toHaveLength(2);
    backend.expectNone('/api/v1/admin/languages');
  });

  it('thêm: gửi code và name đã trim, isActive mặc định bật, thành công thì đóng modal', () => {
    fixture.componentInstance.open(null);
    fixture.detectChanges();
    type('languageCode', 'fr');
    type('languageName', '  Français ');
    submit();

    const req = backend.expectOne('/api/v1/admin/languages');
    expect(req.request.body).toEqual({
      code: 'fr',
      name: 'Français',
      isActive: true,
    });
    const saved = { ...english, id: 3, code: 'fr', name: 'Français' };
    req.flush(apiOk(saved));
    expect(close).toHaveBeenCalledWith(saved);
  });

  it('thêm: mã trùng (409) hiện câu có mã ngay dưới ô mã, modal giữ mở', () => {
    fixture.componentInstance.open(null);
    fixture.detectChanges();
    type('languageCode', 'en');
    type('languageName', 'English');
    submit();

    backend
      .expectOne('/api/v1/admin/languages')
      .flush(
        apiFail('CONFLICT', 'Mã “en” đã có trong danh sách.', [
          { field: 'code', message: 'x' },
        ]),
        {
          status: 409,
          statusText: 'Conflict',
        },
      );
    fixture.detectChanges();

    expect(root().querySelector('#languageCodeError')?.textContent).toContain(
      'validation.language_code_taken',
    );
    expect(input('languageCode').classList).toContain('is-invalid');
    expect(close).not.toHaveBeenCalled();
  });

  it('thêm: 400 ở field code (không có trong ISO 639-1) hiện dưới ô mã', () => {
    fixture.componentInstance.open(null);
    fixture.detectChanges();
    type('languageCode', 'xx');
    type('languageName', 'Xx');
    submit();

    backend
      .expectOne('/api/v1/admin/languages')
      .flush(
        apiFail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
          { field: 'code', message: '2 chữ cái thường theo ISO 639-1' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    expect(root().querySelector('#languageCodeError')?.textContent).toContain(
      'admin.languages.code_hint',
    );
  });

  it('sửa: mã chỉ đọc, chỉ gửi name', () => {
    fixture.componentInstance.open(english);
    fixture.detectChanges();

    expect(input('languageCode').readOnly).toBe(true);
    expect(root().querySelector('#languageActive')).toBeNull();
    type('languageName', 'English (US)');
    submit();

    const req = backend.expectOne('/api/v1/admin/languages/2');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ name: 'English (US)' });
    req.flush(apiOk({ ...english, name: 'English (US)' }));
    expect(close).toHaveBeenCalled();
  });

  it('429 hiện .alert-inline trong modal', () => {
    fixture.componentInstance.open(null);
    fixture.detectChanges();
    type('languageCode', 'fr');
    type('languageName', 'Français');
    submit();

    backend
      .expectOne('/api/v1/admin/languages')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    fixture.detectChanges();

    expect(root().querySelector('.alert-inline')?.textContent).toContain(
      'error.too_many_requests',
    );
  });
});
