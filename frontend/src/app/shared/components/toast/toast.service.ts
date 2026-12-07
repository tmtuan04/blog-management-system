import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error';

export interface Toast {
  id: number;
  type: ToastType;
  /** Key dịch, component toast dịch khi hiện */
  key: string;
  params?: Record<string, unknown>;
}

/** Thời gian toast tự ẩn, như mặc định của Bootstrap */
export const TOAST_DELAY_MS = 5000;

/**
 * Hàng đợi thông báo dùng chung (docs/phase-4-frontend.md mục 3.7).
 * Component `app-toast` (C1) đọc `toasts()` để hiển thị.
 * Toast tự ẩn sau TOAST_DELAY_MS. Cùng một thông báo đang hiện thì không thêm lần nữa
 * (ví dụ mất mạng, nhiều request lỗi cùng lúc chỉ hiện một toast).
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly items = signal<Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  readonly toasts = this.items.asReadonly();

  success(key: string, params?: Record<string, unknown>): void {
    this.push('success', key, params);
  }

  error(key: string, params?: Record<string, unknown>): void {
    this.push('error', key, params);
  }

  dismiss(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.items.update((list) => list.filter((toast) => toast.id !== id));
  }

  private push(
    type: ToastType,
    key: string,
    params?: Record<string, unknown>,
  ): void {
    const same = this.items().some(
      (toast) =>
        toast.type === type &&
        toast.key === key &&
        JSON.stringify(toast.params ?? null) === JSON.stringify(params ?? null),
    );
    if (same) return;

    const toast: Toast = { id: this.nextId++, type, key, params };
    this.items.update((list) => [...list, toast]);
    this.timers.set(
      toast.id,
      setTimeout(() => this.dismiss(toast.id), TOAST_DELAY_MS),
    );
  }
}
