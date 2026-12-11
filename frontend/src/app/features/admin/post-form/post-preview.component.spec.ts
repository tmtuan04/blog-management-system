import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { provideTranslateService } from '@ngx-translate/core';
import { AuthService } from '../../../core/auth/auth.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { registerAppLocales } from '../../../core/i18n/locale';
import {
  PostPreviewComponent,
  PreviewContent,
  PreviewTab,
  readingMinutes,
} from './post-preview.component';

const TABS: PreviewTab[] = [
  { id: 'original', code: 'vi', name: 'Tiếng Việt', role: 'original' },
  { id: 'en', code: 'en', name: 'English', role: 'translation' },
];

const CONTENT: Record<string, PreviewContent> = {
  original: {
    title: '  Ghi chép Hà Giang ',
    excerpt: 'Bốn ngày trên cung đường đèo',
    content: '<h2>Ngày 1</h2><p>Xuất phát từ Hà Nội</p>',
    status: 'published',
    categoryName: 'Du lịch',
    thumbnail: 'uploads/images/cover.webp',
  },
  en: {
    title: '',
    excerpt: ' ',
    content: '<p></p>',
    status: 'draft',
    categoryName: null,
    thumbnail: null,
  },
};

describe('readingMinutes', () => {
  it('như backend: bỏ thẻ và entity, 200 chữ một phút, tối thiểu 1', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('<p></p>')).toBe(1);
    const words = (n: number) =>
      `<p>${Array.from({ length: n }, () => 'chữ').join('&nbsp;')}</p>`;
    expect(readingMinutes(words(200))).toBe(1);
    expect(readingMinutes(words(201))).toBe(2);
    expect(readingMinutes(`<p>${'a '.repeat(450)}</p>`)).toBe(3);
  });
});

describe('PostPreviewComponent', () => {
  beforeAll(() => registerAppLocales());

  const dismiss = vi.fn();

  function setup(tabs = TABS, active = 'original') {
    dismiss.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService({ fallbackLang: 'vi' }),
        { provide: NgbActiveModal, useValue: { dismiss } },
        {
          provide: AuthService,
          useValue: {
            user: signal({
              id: 2,
              fullName: 'Nguyễn Văn An',
              email: 'an@blog.local',
              avatar: null,
              role: 'blog_owner',
            }),
          },
        },
        { provide: LanguageService, useValue: { uiLang: signal('vi') } },
      ],
    });
    const fixture = TestBed.createComponent(PostPreviewComponent);
    const activeTab = signal(active);
    const read = vi.fn((id: string) => CONTENT[id]);
    fixture.componentInstance.source.set({
      tabs: signal(tabs),
      activeTab,
      read,
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);
    const text = (selector: string) =>
      q(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    return { fixture, root, q, text, activeTab, read };
  }

  it('dựng bài như trang chi tiết: tiêu đề, tóm tắt, tác giả, danh mục, phút đọc, ảnh bìa, nội dung', () => {
    const { q, text } = setup();
    expect(text('.post-preview__title')).toBe(
      'admin.post_form.preview · post.status.published',
    );
    expect(q('.post-preview__page')?.getAttribute('lang')).toBe('vi');
    expect(text('.post-detail__title')).toBe('Ghi chép Hà Giang');
    expect(text('.post-detail__subtitle')).toBe('Bốn ngày trên cung đường đèo');
    expect(text('.post-detail__author-name')).toBe('Nguyễn Văn An');
    expect(text('.post-detail__category')).toBe('Du lịch');
    expect(q('.post-detail__category')?.tagName).toBe('SPAN');
    expect(text('.post-detail__meta')).toContain('1 post.min_read');
    expect(q('.post-detail__meta time')?.getAttribute('datetime')).toMatch(
      /^\d{4}-\d{2}-\d{2}T/,
    );
    expect(
      q<HTMLImageElement>('.post-detail__cover img')?.getAttribute('src'),
    ).toBe('/uploads/images/cover.webp');
    expect(q('.post-detail__content.prose h2')?.textContent).toBe('Ngày 1');
    expect(q('.post-preview__page a')).toBeNull();
    expect(q('iframe')).toBeNull();
  });

  it('bản còn trống: chữ thay cho tiêu đề, nội dung; không có tóm tắt, danh mục, ảnh bìa', () => {
    const { q, text } = setup(TABS, 'en');
    expect(q('.post-preview__page')?.getAttribute('lang')).toBe('en');
    expect(text('.post-detail__title')).toBe('admin.post_preview.empty_title');
    expect(q('.post-detail__title')?.classList).toContain('text-body-tertiary');
    expect(q('.post-detail__subtitle')).toBeNull();
    expect(q('.post-detail__category')).toBeNull();
    expect(q('.post-detail__cover')).toBeNull();
    expect(text('.post-detail__content')).toBe(
      'admin.post_preview.empty_content',
    );
  });

  it('một tab: không có ô chọn ngôn ngữ', () => {
    const { q } = setup([TABS[0]]);
    expect(q('#postPreviewLanguage')).toBeNull();
  });

  it('nhiều tab: ô chọn ngôn ngữ chọn sẵn tab đang mở; đổi thì tab trên form đổi theo và dựng lại', () => {
    const { fixture, q, text, activeTab, read } = setup();
    const select = q<HTMLSelectElement>('#postPreviewLanguage')!;
    expect(
      Array.from(select.options).map((o) => o.textContent?.trim()),
    ).toEqual([
      'Tiếng Việt · admin.post_form.original',
      'English · admin.post_form.translation',
    ]);
    expect(select.value).toBe('original');

    select.value = 'en';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(activeTab()).toBe('en');
    expect(read).toHaveBeenLastCalledWith('en');
    expect(text('.post-preview__title')).toBe(
      'admin.post_form.preview · post.status.draft',
    );
    expect(text('.post-detail__title')).toBe('admin.post_preview.empty_title');
  });

  it('nút Desktop / Mobile: đổi cỡ khung, aria-pressed theo nút đang chọn', () => {
    const { fixture, root, q } = setup();
    const buttons = Array.from(
      root.querySelectorAll<HTMLButtonElement>('.post-preview__device'),
    );
    expect(q('.post-preview__frame')?.dataset['device']).toBe('desktop');
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
    ]);

    buttons[1].click();
    fixture.detectChanges();
    expect(q('.post-preview__frame')?.dataset['device']).toBe('mobile');
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
    ]);
  });

  it('nút đóng: đóng hộp', () => {
    const { q } = setup();
    q<HTMLButtonElement>('.btn-close')!.click();
    expect(dismiss).toHaveBeenCalled();
  });
});
