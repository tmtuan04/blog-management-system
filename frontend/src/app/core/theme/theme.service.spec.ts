import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

/** jsdom không có matchMedia: giả lập hệ điều hành sáng / tối */
function mockSystemTheme(dark: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: () => ({
      matches: dark,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

describe('ThemeService', () => {
  beforeEach(() => localStorage.clear());

  // Trả lại window.matchMedia và <html> như cũ để test sau không dùng nhầm giá trị test trước
  afterEach(() => {
    Reflect.deleteProperty(window, 'matchMedia');
    document.documentElement.removeAttribute('data-bs-theme');
  });

  it('chưa chọn lần nào: theo hệ điều hành', () => {
    mockSystemTheme(true);
    expect(TestBed.inject(ThemeService).theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
  });

  it('đã lưu thì dùng giá trị đã lưu', () => {
    mockSystemTheme(true);
    localStorage.setItem('theme', 'light');
    expect(TestBed.inject(ThemeService).theme()).toBe('light');
  });

  it('toggle: đổi data-bs-theme và ghi localStorage', () => {
    mockSystemTheme(false);
    const theme = TestBed.inject(ThemeService);
    theme.toggle();
    expect(theme.isDark()).toBe(true);
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
  });

  it('tab khác đổi theme thì tab này đổi theo', () => {
    mockSystemTheme(false);
    const theme = TestBed.inject(ThemeService);
    localStorage.setItem('theme', 'dark');
    window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }));
    expect(theme.theme()).toBe('dark');
  });
});
