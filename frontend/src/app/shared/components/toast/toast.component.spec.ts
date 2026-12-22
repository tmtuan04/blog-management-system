import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { ToastComponent } from './toast.component';
import { TOAST_DELAY_MS, ToastService } from './toast.service';

describe('ToastComponent', () => {
  let fixture: ComponentFixture<ToastComponent>;
  let host: HTMLElement;
  let toast: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    fixture = TestBed.createComponent(ToastComponent);
    host = fixture.nativeElement as HTMLElement;
    toast = TestBed.inject(ToastService);
    fixture.autoDetectChanges();
  });

  afterEach(() => vi.useRealTimers());

  const region = (live: string) =>
    host.querySelector<HTMLElement>(`[aria-live="${live}"]`);

  it('hai vùng aria-live có sẵn khi chưa có toast', () => {
    expect(host.querySelectorAll('.toast')).toHaveLength(0);
    expect(region('assertive')).not.toBeNull();
    expect(region('polite')).not.toBeNull();
  });

  it('toast lỗi chèn vào vùng assertive, thành công vào vùng polite', async () => {
    const assertive = region('assertive');
    const polite = region('polite');
    toast.error('error.network_error');
    toast.success('admin.posts.delete_success');
    await vi.advanceTimersByTimeAsync(0);

    // Cùng một phần tử vùng như trước khi có toast, không render lại
    expect(region('assertive')).toBe(assertive);
    expect(region('polite')).toBe(polite);
    expect(assertive?.querySelectorAll('.toast')).toHaveLength(1);
    expect(assertive?.querySelector('.toast__icon--error')).not.toBeNull();
    expect(polite?.querySelectorAll('.toast')).toHaveLength(1);
    expect(polite?.querySelector('.toast__icon--error')).toBeNull();
  });

  it('toast info vào vùng polite, tiêu đề "Thông báo" và icon riêng', async () => {
    toast.info('post.no_translation', { language: 'English' });
    await vi.advanceTimersByTimeAsync(0);

    const polite = region('polite');
    expect(polite?.querySelectorAll('.toast')).toHaveLength(1);
    expect(polite?.querySelector('.toast__icon--info')).not.toBeNull();
    expect(polite?.querySelector('.bi-check-circle-fill')).toBeNull();
    expect(region('assertive')?.querySelectorAll('.toast')).toHaveLength(0);
    expect(polite?.querySelector('strong')?.textContent?.trim()).toBe(
      'common.notice',
    );
  });

  it('rê chuột lên toast thì không tự ẩn', async () => {
    toast.success('admin.posts.delete_success');
    await vi.advanceTimersByTimeAsync(0);
    const el = host.querySelector('.toast');
    el?.dispatchEvent(new MouseEvent('mouseenter'));
    await vi.advanceTimersByTimeAsync(TOAST_DELAY_MS * 2);
    fixture.detectChanges();
    expect(host.querySelectorAll('.toast')).toHaveLength(1);

    el?.dispatchEvent(new MouseEvent('mouseleave'));
    await vi.advanceTimersByTimeAsync(TOAST_DELAY_MS);
    fixture.detectChanges();
    expect(host.querySelectorAll('.toast')).toHaveLength(0);
  });

  it('focus vào nút đóng thì không tự ẩn', async () => {
    toast.error('error.network_error');
    await vi.advanceTimersByTimeAsync(0);
    host
      .querySelector('.btn-close')
      ?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(TOAST_DELAY_MS * 2);
    fixture.detectChanges();
    expect(host.querySelectorAll('.toast')).toHaveLength(1);
  });
});
