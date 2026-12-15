import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { registerAppLocales } from '../../../core/i18n/locale';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { PagesPageComponent } from './pages-page.component';

describe('PagesPageComponent', () => {
  let fixture: ComponentFixture<PagesPageComponent>;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PagesPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => backend.verify());

  const root = () => fixture.nativeElement as HTMLElement;

  it('đang tải có skeleton; xong thì mỗi trang một dòng với ngôn ngữ, trạng thái, nút Sửa', () => {
    expect(root().querySelectorAll('.placeholder-glow tr')).toHaveLength(3);
    backend.expectOne('/api/v1/admin/pages').flush(
      apiOk([
        {
          key: 'about',
          title: 'Giới thiệu',
          languages: ['vi', 'en'],
          isVisible: true,
          updatedAt: '2026-08-01T05:00:00.000Z',
        },
        {
          key: 'privacy',
          title: 'Chính sách bảo mật',
          languages: ['vi'],
          isVisible: false,
          updatedAt: '2026-09-28T05:00:00.000Z',
        },
      ]),
    );
    fixture.detectChanges();

    const rows = root().querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Giới thiệu');
    expect(rows[0].textContent).toContain('01/08/2026');
    expect(rows[0].textContent).toContain('admin.pages.visible');
    expect(
      Array.from(rows[0].querySelectorAll('.status-badge__code')).map((badge) =>
        badge.textContent?.trim(),
      ),
    ).toEqual(['VI', 'EN']);
    expect(rows[1].textContent).toContain('admin.pages.hidden');
    expect(rows[1].querySelector('.status-badge--muted')).not.toBeNull();
    expect(rows[1].querySelector('a')?.getAttribute('href')).toBe(
      '/admin/pages/privacy/edit',
    );
  });

  it('lỗi 403: không hiện bảng, toast error.forbidden', () => {
    backend
      .expectOne('/api/v1/admin/pages')
      .flush(apiFail('FORBIDDEN'), { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(root().querySelector('table')).toBeNull();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map((toast) => toast.key),
    ).toEqual(['error.forbidden']);
  });
});
