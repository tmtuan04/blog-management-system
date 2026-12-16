import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LanguageService } from '../../core/i18n/language.service';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { ToastService } from '../../shared/components/toast/toast.service';
import { StaticPageComponent } from './static-page.component';

describe('StaticPageComponent', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        provideRouter(
          [{ path: 'pages/:key', component: StaticPageComponent }],
          withComponentInputBinding(),
        ),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    backend.verify();
    localStorage.removeItem('lang'); // language.use() ghi lại
  });

  const el = (selector: string) =>
    (harness.fixture.nativeElement as HTMLElement).querySelector(selector);

  async function open(key: string): Promise<void> {
    await harness.navigateByUrl(`/pages/${key}`);
    harness.detectChanges();
  }

  function respond(key: string, title: string, content = '<p>x</p>') {
    const req = backend.expectOne(`/api/v1/pages/${key}`);
    req.flush(apiOk({ key, title, content }));
    harness.detectChanges();
    return req.request;
  }

  it('hiện tiêu đề, nội dung HTML và đặt <title>; thẻ script bị bỏ', async () => {
    await open('about');
    expect(el('[aria-busy]')).not.toBeNull();
    respond(
      'about',
      'Giới thiệu',
      '<h2>Mục đích</h2><script>alert(1)</script>',
    );

    expect(el('h1')?.textContent?.trim()).toBe('Giới thiệu');
    expect(el('.prose h2')?.textContent).toBe('Mục đích');
    expect(el('.prose script')).toBeNull();
    expect(TestBed.inject(Title).getTitle()).toContain('Giới thiệu');
  });

  it('trang ẩn hoặc key sai: màn 404 tại chỗ, giữ URL, không toast', async () => {
    await open('khong-co');
    backend
      .expectOne('/api/v1/pages/khong-co')
      .flush(apiFail('NOT_FOUND'), { status: 404, statusText: 'Not Found' });
    harness.detectChanges();

    expect(el('app-error-page')).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/pages/khong-co');
    expect(TestBed.inject(ToastService).toasts()).toEqual([]);
  });

  it('chuyển sang trang khác: tải trang mới', async () => {
    await open('about');
    respond('about', 'Giới thiệu');
    await open('contact');
    respond('contact', 'Liên hệ');
    expect(el('h1')?.textContent?.trim()).toBe('Liên hệ');
  });

  it('đổi ngôn ngữ: tải lại bằng ngôn ngữ mới, giữ URL', async () => {
    await open('about');
    respond('about', 'Giới thiệu');

    await TestBed.inject(LanguageService).use('en');
    harness.detectChanges();
    const request = respond('about', 'About');

    expect(request.headers.get('Accept-Language')).toBe('en');
    expect(el('h1')?.textContent?.trim()).toBe('About');
    expect(TestBed.inject(Title).getTitle()).toContain('About');
  });

  it('lỗi 4xx khác: toast error.<code>, không hiện 404', async () => {
    await open('about');
    backend
      .expectOne('/api/v1/pages/about')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    harness.detectChanges();

    expect(el('app-error-page')).toBeNull();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map((toast) => toast.key),
    ).toEqual(['error.too_many_requests']);
  });
});
