import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { LanguageService } from '../../../core/i18n/language.service';
import { Language } from '../../../core/models/language.model';
import { LanguageSwitcherComponent } from './language-switcher.component';

const LANGUAGES: Language[] = [
  { code: 'vi', name: 'Tiếng Việt', isDefault: true },
  { code: 'en', name: 'English', isDefault: false },
];

describe('LanguageSwitcherComponent', () => {
  let fixture: ComponentFixture<LanguageSwitcherComponent>;
  const current = signal('vi');
  const languages = signal<Language[]>(LANGUAGES);
  const use = vi.fn(async (code: string) => current.set(code));

  beforeEach(() => {
    current.set('vi');
    languages.set(LANGUAGES);
    use.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService({ fallbackLang: 'vi' }),
        { provide: LanguageService, useValue: { current, languages, use } },
      ],
    });
  });

  function render(variant?: 'dropdown' | 'buttons'): HTMLElement {
    fixture = TestBed.createComponent(LanguageSwitcherComponent);
    if (variant) fixture.componentRef.setInput('variant', variant);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  describe('dropdown (header)', () => {
    const items = (root: HTMLElement) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('.dropdown-item'));

    it('nút hiện mã ngôn ngữ đang chọn, menu liệt kê ngôn ngữ đang hoạt động', () => {
      const root = render();
      expect(
        root.querySelector('[ngbDropdownToggle]')?.textContent?.trim(),
      ).toBe('VI');
      expect(items(root).map((item) => item.textContent?.trim())).toEqual([
        'Tiếng Việt',
        'English',
      ]);
    });

    it('mục đang chọn có .active, aria-current và dấu check', () => {
      const [vi, en] = items(render());
      expect(vi.classList).toContain('active');
      expect(vi.getAttribute('aria-current')).toBe('true');
      expect(vi.querySelector('.bi-check2')).not.toBeNull();
      expect(en.classList).not.toContain('active');
      expect(en.hasAttribute('aria-current')).toBe(false);
    });

    it('bấm ngôn ngữ khác thì gọi use(code), nút đổi theo', () => {
      const root = render();
      items(root)[1].click();
      expect(use).toHaveBeenCalledWith('en');
      fixture.detectChanges();
      expect(
        root.querySelector('[ngbDropdownToggle]')?.textContent?.trim(),
      ).toBe('EN');
      expect(items(root)[1].classList).toContain('active');
    });

    it('bấm lại ngôn ngữ đang chọn thì không gọi use', () => {
      items(render())[0].click();
      expect(use).not.toHaveBeenCalled();
    });
  });

  describe('buttons (offcanvas mobile)', () => {
    const buttons = (root: HTMLElement) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('.btn-group .btn'));

    it('nhãn "Ngôn ngữ" gắn với .btn-group qua aria-labelledby', () => {
      const root = render('buttons');
      const label = root.querySelector('.public-offcanvas__label')!;
      const group = root.querySelector('.btn-group')!;
      expect(label.id).toMatch(/^languageLabel\d+$/);
      expect(group.getAttribute('role')).toBe('group');
      expect(group.getAttribute('aria-labelledby')).toBe(label.id);
      expect(root.querySelector('.dropdown')).toBeNull();
    });

    it('nút đang chọn btn-primary + aria-pressed="true", nút khác outline', () => {
      const [vi, en] = buttons(render('buttons'));
      expect(vi.textContent?.trim()).toBe('Tiếng Việt');
      expect(vi.className).toBe('btn btn-sm btn-primary');
      expect(vi.getAttribute('aria-pressed')).toBe('true');
      expect(en.className).toBe('btn btn-sm btn-outline-secondary');
      expect(en.getAttribute('aria-pressed')).toBe('false');
    });

    it('bấm nút khác thì gọi use(code) và đổi nút được chọn', () => {
      const root = render('buttons');
      buttons(root)[1].click();
      expect(use).toHaveBeenCalledWith('en');
      fixture.detectChanges();
      const [vi, en] = buttons(root);
      expect(vi.getAttribute('aria-pressed')).toBe('false');
      expect(en.getAttribute('aria-pressed')).toBe('true');
      expect(en.classList).toContain('btn-primary');
    });

    it('bấm nút đang chọn thì không gọi use', () => {
      buttons(render('buttons'))[0].click();
      expect(use).not.toHaveBeenCalled();
    });

    it('danh sách rỗng (chưa tải được) thì không có nút nào', () => {
      languages.set([]);
      expect(buttons(render('buttons'))).toHaveLength(0);
    });
  });
});
