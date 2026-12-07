import { TestBed } from '@angular/core/testing';
import { TOAST_DELAY_MS, ToastService } from './toast.service';

describe('ToastService', () => {
  let toast: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    toast = TestBed.inject(ToastService);
  });

  afterEach(() => vi.useRealTimers());

  it('tự ẩn sau TOAST_DELAY_MS', () => {
    toast.success('admin.posts.delete_success');
    expect(toast.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(TOAST_DELAY_MS);
    expect(toast.toasts()).toHaveLength(0);
  });

  it('cùng một thông báo đang hiện thì không thêm lần nữa', () => {
    toast.error('error.network_error');
    toast.error('error.network_error');
    expect(toast.toasts()).toHaveLength(1);
  });

  it('bấm đóng thì ẩn ngay', () => {
    toast.success('a');
    toast.dismiss(toast.toasts()[0].id);
    expect(toast.toasts()).toHaveLength(0);
  });
});
