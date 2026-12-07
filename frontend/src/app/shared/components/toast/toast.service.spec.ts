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

  it('thông báo trùng thì đếm lại giờ của toast đang hiện', () => {
    toast.success('admin.posts.delete_success');
    vi.advanceTimersByTime(TOAST_DELAY_MS - 500);
    toast.success('admin.posts.delete_success');
    vi.advanceTimersByTime(TOAST_DELAY_MS - 1);
    expect(toast.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toast.toasts()).toHaveLength(0);
  });

  it('chuột ở trên toast thì không tự ẩn, rời đi thì đếm lại từ đầu', () => {
    toast.error('error.network_error');
    const id = toast.toasts()[0].id;
    vi.advanceTimersByTime(TOAST_DELAY_MS - 1000);
    toast.pause(id, 'hover');
    vi.advanceTimersByTime(TOAST_DELAY_MS * 3);
    expect(toast.toasts()).toHaveLength(1);

    toast.resume(id, 'hover');
    vi.advanceTimersByTime(TOAST_DELAY_MS - 1);
    expect(toast.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toast.toasts()).toHaveLength(0);
  });

  it('còn focus trong toast thì chuột rời đi vẫn chưa đếm', () => {
    toast.error('error.network_error');
    const id = toast.toasts()[0].id;
    toast.pause(id, 'hover');
    toast.pause(id, 'focus');
    toast.resume(id, 'hover');
    vi.advanceTimersByTime(TOAST_DELAY_MS * 2);
    expect(toast.toasts()).toHaveLength(1);

    toast.resume(id, 'focus');
    vi.advanceTimersByTime(TOAST_DELAY_MS);
    expect(toast.toasts()).toHaveLength(0);
  });

  it('đang dừng thì thông báo trùng không bật lại giờ', () => {
    toast.error('error.network_error');
    toast.pause(toast.toasts()[0].id, 'focus');
    toast.error('error.network_error');
    vi.advanceTimersByTime(TOAST_DELAY_MS * 2);
    expect(toast.toasts()).toHaveLength(1);
  });

  it('pause / resume sau khi toast đã đóng thì bỏ qua', () => {
    toast.success('a');
    const id = toast.toasts()[0].id;
    toast.pause(id, 'focus');
    toast.dismiss(id);
    toast.resume(id, 'focus');
    toast.pause(id, 'hover');
    expect(toast.toasts()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
