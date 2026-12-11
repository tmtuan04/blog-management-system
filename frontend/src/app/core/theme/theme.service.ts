import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

/** Cùng key với html/js/theme.js và script chặn trong index.html */
export const THEME_STORAGE_KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Giao diện sáng/tối (UC10, docs/phase-4-frontend.md mục 3.5).
 * Lần đầu theo hệ điều hành; người dùng đã chọn thì lưu localStorage "theme".
 * Script chặn trong index.html đặt data-bs-theme trước khi app chạy, service này giữ trạng thái sau đó.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly win = this.document.defaultView;
  private readonly media = this.win?.matchMedia?.(DARK_QUERY) ?? null;

  private readonly state = signal<Theme>(this.preferred());
  readonly theme = this.state.asReadonly();
  readonly isDark = computed(() => this.state() === 'dark');

  constructor() {
    this.apply(this.state());

    // Chưa tự chọn thì đổi theo khi hệ điều hành đổi sáng/tối
    this.media?.addEventListener('change', () => {
      if (!this.stored()) this.apply(this.preferred());
    });

    // Đổi theme ở tab khác thì tab này đổi theo
    this.win?.addEventListener('storage', (event) => {
      if (event.key === THEME_STORAGE_KEY) this.apply(this.preferred());
    });
  }

  toggle(): void {
    this.set(this.isDark() ? 'light' : 'dark');
  }

  set(theme: Theme): void {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Trình duyệt chặn localStorage: vẫn đổi được, chỉ không nhớ khi tải lại
    }
    this.apply(theme);
  }

  private apply(theme: Theme): void {
    this.state.set(theme);
    this.document.documentElement.setAttribute('data-bs-theme', theme);
  }

  private stored(): Theme | null {
    try {
      const value = localStorage.getItem(THEME_STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch {
      return null;
    }
  }

  private preferred(): Theme {
    return this.stored() ?? (this.media?.matches ? 'dark' : 'light');
  }
}
