import { Injectable, signal } from '@angular/core';

/** `info`: thông báo trung tính, không phải lỗi cũng không phải thao tác vừa xong (ví dụ bài chưa có bản dịch) */
export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  type: ToastType;
  /** Key dịch, component toast dịch khi hiện */
  key: string;
  params?: Record<string, unknown>;
}

/** Lý do dừng đếm giờ: chuột đang ở trên toast, hoặc focus đang ở trong toast */
export type ToastHold = 'hover' | 'focus';

/** Thời gian toast tự ẩn, như mặc định của Bootstrap */
export const TOAST_DELAY_MS = 5000;

/**
 * Hàng đợi thông báo dùng chung (docs/phase-4-frontend.md mục 3.7).
 * Component `app-toast` (C1) đọc `toasts()` để hiển thị.
 * Toast tự ẩn sau TOAST_DELAY_MS. Như Toast của Bootstrap, chuột hoặc focus đang ở trên toast thì
 * dừng đếm, rời đi thì đếm lại từ đầu.
 * Cùng một thông báo đang hiện thì không thêm lần nữa mà đếm lại giờ của toast đó
 * (ví dụ mất mạng, nhiều request lỗi cùng lúc chỉ hiện một toast).
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly items = signal<Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly holds = new Map<number, Set<ToastHold>>();

  readonly toasts = this.items.asReadonly();

  success(key: string, params?: Record<string, unknown>): void {
    this.push('success', key, params);
  }

  error(key: string, params?: Record<string, unknown>): void {
    this.push('error', key, params);
  }

  info(key: string, params?: Record<string, unknown>): void {
    this.push('info', key, params);
  }

  dismiss(id: number): void {
    this.clearTimer(id);
    this.holds.delete(id);
    this.items.update((list) => list.filter((toast) => toast.id !== id));
  }

  /** Dừng đếm giờ tự ẩn (mouseenter, focusin) */
  pause(id: number, reason: ToastHold): void {
    if (!this.exists(id)) return;
    const reasons = this.holds.get(id) ?? new Set<ToastHold>();
    reasons.add(reason);
    this.holds.set(id, reasons);
    this.clearTimer(id);
  }

  /** Bỏ một lý do dừng (mouseleave, focusout); hết lý do thì đếm lại từ đầu */
  resume(id: number, reason: ToastHold): void {
    const reasons = this.holds.get(id);
    if (!reasons?.delete(reason) || reasons.size > 0) return;
    this.holds.delete(id);
    this.startTimer(id);
  }

  private push(
    type: ToastType,
    key: string,
    params?: Record<string, unknown>,
  ): void {
    const same = this.items().find(
      (toast) =>
        toast.type === type &&
        toast.key === key &&
        JSON.stringify(toast.params ?? null) === JSON.stringify(params ?? null),
    );
    if (same) {
      if (!this.holds.has(same.id)) this.startTimer(same.id);
      return;
    }

    const toast: Toast = { id: this.nextId++, type, key, params };
    this.items.update((list) => [...list, toast]);
    this.startTimer(toast.id);
  }

  private startTimer(id: number): void {
    if (!this.exists(id)) return;
    this.clearTimer(id);
    this.timers.set(
      id,
      setTimeout(() => this.dismiss(id), TOAST_DELAY_MS),
    );
  }

  private clearTimer(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
  }

  private exists(id: number): boolean {
    return this.items().some((toast) => toast.id === id);
  }
}
