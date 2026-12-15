import { HttpTestingController } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { LanguageService } from '../../../core/i18n/language.service';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminCategory } from './admin-categories.models';
import {
  CategoryFormModalComponent,
  defaultNameRequired,
} from './category-form-modal.component';

const languages = [
  { code: 'vi', name: 'Tiếng Việt', isDefault: true },
  { code: 'en', name: 'English', isDefault: false },
];

const existing: AdminCategory = {
  id: 4,
  translations: [
    { code: 'vi', name: 'Lập trình', slug: 'lap-trinh' },
    { code: 'en', name: 'Programming', slug: 'programming' },
    { code: 'ja', name: 'プログラミング', slug: 'puroguramingu' },
  ],
  postCount: 6,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('defaultNameRequired', () => {
  it('rỗng hoặc chỉ khoảng trắng: lỗi kèm tên ngôn ngữ làm tham số dịch', () => {
    const validator = defaultNameRequired('Tiếng Việt');
    expect(validator(new FormControl(''))).toEqual({
      defaultRequired: { language: 'Tiếng Việt' },
    });
    expect(validator(new FormControl('   '))).not.toBeNull();
  });
  it('có tên: hợp lệ', () => {
    expect(defaultNameRequired('Tiếng Việt')(new FormControl('Du lịch'))).toBe(
      null,
    );
  });
});

describe('CategoryFormModalComponent', () => {
  let fixture: ComponentFixture<CategoryFormModalComponent>;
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
          useValue: { languages: signal(languages), current: () => 'vi' },
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CategoryFormModalComponent);
  });

  afterEach(() => backend.verify());

  const root = () => fixture.nativeElement as HTMLElement;
  const input = (code: string) =>
    root().querySelector<HTMLInputElement>(`#categoryName-${code}`)!;

  function open(category: AdminCategory | null): void {
    fixture.componentInstance.open(category);
    fixture.detectChanges();
  }

  function type(code: string, value: string): void {
    const el = input(code);
    el.value = value;
    el.dispatchEvent(new Event('input'));
  }

  function submit(): void {
    root()
      .querySelector<HTMLFormElement>('form')!
      .dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('mỗi ngôn ngữ đang hoạt động một ô tên, ô mặc định có chữ "(mặc định)"', () => {
    open(null);

    expect(root().querySelectorAll('input.form-control')).toHaveLength(2);
    expect(
      root().querySelector('label[for="categoryName-vi"]')?.textContent,
    ).toContain('admin.categories.default_suffix');
    expect(
      root().querySelector('label[for="categoryName-en"]')?.textContent,
    ).not.toContain('admin.categories.default_suffix');
  });

  it('thêm: thiếu tên ngôn ngữ mặc định thì báo lỗi dưới ô đó, không gọi API', () => {
    open(null);
    type('en', 'Travel');
    submit();

    expect(
      root().querySelector('#categoryNameError-vi')?.textContent,
    ).toContain('validation.category_name_default_required');
    expect(input('vi').classList).toContain('is-invalid');
    backend.expectNone('/api/v1/admin/categories');
  });

  it('thêm: tên 1 ký tự báo lỗi độ dài', () => {
    open(null);
    type('vi', 'A');
    submit();

    expect(
      root().querySelector('#categoryNameError-vi')?.textContent,
    ).toContain('validation.category_name_length');
    backend.expectNone('/api/v1/admin/categories');
  });

  it('thêm: gửi names đã trim, ô tiếng Anh trống gửi chuỗi rỗng, xong thì đóng modal', () => {
    open(null);
    type('vi', '  Du lịch ');
    submit();

    const req = backend.expectOne('/api/v1/admin/categories');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ names: { vi: 'Du lịch', en: '' } });
    const saved = { ...existing, id: 9 };
    req.flush(apiOk(saved));
    expect(close).toHaveBeenCalledWith(saved);
  });

  it('sửa: điền sẵn tên, hiện slug dưới ô, không gửi ngôn ngữ đã tắt (ja)', () => {
    open(existing);

    expect(input('vi').value).toBe('Lập trình');
    expect(root().querySelector('#categoryNameHelp-vi')?.textContent).toContain(
      'lap-trinh',
    );
    expect(root().querySelector('#categoryName-ja')).toBeNull();

    type('en', '');
    submit();

    const req = backend.expectOne('/api/v1/admin/categories/4');
    expect(req.request.method).toBe('PATCH');
    // en trống: gửi '' để backend xóa tên tiếng Anh; không có ja để giữ nguyên
    expect(req.request.body).toEqual({ names: { vi: 'Lập trình', en: '' } });
    req.flush(apiOk(existing));
    expect(close).toHaveBeenCalled();
  });

  it('lỗi 400 ở field names.en hiện dưới ô tiếng Anh, modal giữ mở', () => {
    open(null);
    type('vi', 'Du lịch');
    submit();

    backend
      .expectOne('/api/v1/admin/categories')
      .flush(
        apiFail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
          { field: 'names.en', message: 'Tên danh mục từ 2 đến 150 ký tự.' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    expect(
      root().querySelector('#categoryNameError-en')?.textContent,
    ).toContain('Tên danh mục từ 2 đến 150 ký tự.');
    expect(close).not.toHaveBeenCalled();
  });

  it('404 (danh mục đã bị xóa ở nơi khác) hiện .alert-inline trong modal', () => {
    open(existing);
    submit();

    backend
      .expectOne('/api/v1/admin/categories/4')
      .flush(apiFail('NOT_FOUND'), { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(root().querySelector('.alert-inline')?.textContent).toContain(
      'error.not_found',
    );
  });
});
