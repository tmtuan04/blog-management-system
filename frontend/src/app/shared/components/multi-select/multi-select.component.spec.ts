import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideTranslateService } from '@ngx-translate/core';
import {
  MultiSelectComponent,
  MultiSelectOption,
  normalizeSearch,
} from './multi-select.component';

const LANGUAGES: MultiSelectOption[] = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'ja', label: '日本語' },
];

@Component({
  imports: [ReactiveFormsModule, MultiSelectComponent],
  template: `
    <span id="translationsLabel">Bản dịch</span>
    <app-multi-select
      [formControl]="control"
      [options]="options()"
      labelledBy="translationsLabel"
      placeholder="ph"
      searchLabel="search"
      noMatch="none"
      countUnit="unit"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
  readonly control = new FormControl<string[]>([], { nonNullable: true });
  readonly options = signal<MultiSelectOption[]>(LANGUAGES);
}

describe('MultiSelectComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
  });

  async function setup(value: string[] = []) {
    const fixture = TestBed.createComponent(HostComponent);
    const host = fixture.componentInstance;
    host.control.setValue(value);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);
    const qa = <T extends HTMLElement = HTMLElement>(selector: string) =>
      Array.from(root.querySelectorAll<T>(selector));
    const toggle = q<HTMLButtonElement>('.multi-select__toggle')!;
    const text = (selector: string) =>
      q(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const chips = () =>
      qa('.multi-select__chip [data-chip-label]').map((el) =>
        el.textContent?.trim(),
      );
    const open = async () => {
      toggle.click();
      await fixture.whenStable();
    };
    const optionBox = (value: string) =>
      qa<HTMLInputElement>('.multi-select__option input').find(
        (input) => input.value === value,
      );
    const click = async (el: HTMLElement | undefined | null) => {
      el!.click();
      await fixture.whenStable();
    };
    const search = async (query: string) => {
      const input = q<HTMLInputElement>('.multi-select__search input')!;
      input.value = query;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return {
      fixture,
      host,
      q,
      qa,
      toggle,
      text,
      chips,
      open,
      optionBox,
      click,
      search,
    };
  }

  it('normalizeSearch: bỏ dấu, chữ thường, đ thành d', () => {
    expect(normalizeSearch(' Tiếng Việt ')).toBe('tieng viet');
    expect(normalizeSearch('Đức')).toBe('duc');
  });

  it('chưa chọn: chữ gợi ý; nút mở menu đọc nhãn ô và giá trị', async () => {
    const { q, toggle, text } = await setup();
    expect(text('.multi-select__placeholder')).toBe('ph');
    expect(q('.multi-select__chips')).toBeNull();
    const valueId = q('.multi-select__value')!.id;
    expect(toggle.getAttribute('aria-labelledby')).toBe(
      `translationsLabel ${valueId}`,
    );
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('chip theo thứ tự options, không theo thứ tự giá trị', async () => {
    const { chips, q } = await setup(['fr', 'en']);
    expect(chips()).toEqual(['English', 'Français']);
    expect(q('.multi-select__more')).toBeNull();
    expect(q('.multi-select__placeholder')).toBeNull();
  });

  it('chọn nhiều hơn 3: 3 chip đầu và "+N", title là tên các lựa chọn bị gộp', async () => {
    const { chips, q } = await setup(['vi', 'en', 'fr', 'de']);
    expect(chips()).toEqual(['Tiếng Việt', 'English', 'Français']);
    const more = q('.multi-select__more')!;
    expect(more.textContent?.trim()).toBe('+1');
    expect(more.title).toBe('Deutsch');
  });

  it('chọn hết (nhiều hơn 3): "Tất cả (N đơn vị)" thay cho chip', async () => {
    const { text, q } = await setup(LANGUAGES.map((l) => l.value));
    expect(text('.multi-select__summary')).toBe('common.all (5 unit)');
    expect(q('.multi-select__chips')).toBeNull();
  });

  it('chọn hết nhưng không quá 3: vẫn là chip', async () => {
    const { host, fixture, chips, q } = await setup(['vi', 'en']);
    host.options.set(LANGUAGES.slice(0, 2));
    await fixture.whenStable();
    expect(chips()).toEqual(['Tiếng Việt', 'English']);
    expect(q('.multi-select__summary')).toBeNull();
  });

  it('mở menu: checkbox theo giá trị; tick một ô thì giá trị theo thứ tự options', async () => {
    const { host, toggle, open, optionBox, click } = await setup(['ja']);
    await open();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(optionBox('ja')?.checked).toBe(true);
    expect(optionBox('en')?.checked).toBe(false);

    await click(optionBox('en'));
    expect(host.control.value).toEqual(['en', 'ja']);

    await click(optionBox('ja'));
    expect(host.control.value).toEqual(['en']);
  });

  it('ô tìm: không phân biệt dấu; không khớp thì hiện noMatch, ẩn "Chọn tất cả"', async () => {
    const { open, search, qa, q, text } = await setup();
    await open();
    await search('tieng');
    expect(
      qa('.multi-select__option label').map((l) => l.textContent?.trim()),
    ).toEqual(['Tiếng Việt']);
    expect(q('.multi-select__empty')).toBeNull();

    await search('xyz');
    expect(qa('.multi-select__option')).toHaveLength(0);
    expect(text('.multi-select__empty')).toBe('none');
    expect(q('.multi-select__all')).toBeNull();
  });

  it('"Chọn tất cả" chỉ tác động các lựa chọn đang hiện; ô ở trạng thái lưng chừng khi chọn một phần', async () => {
    const { host, open, search, q, click } = await setup(['ja']);
    await open();
    const all = () => q<HTMLInputElement>('.multi-select__all input')!;
    expect(all().indeterminate).toBe(true);
    expect(all().checked).toBe(false);

    await search('e'); // Tiếng Việt, English, Deutsch; Français và 日本語 bị lọc
    await click(all());
    // Français không đang hiện nên không bị chọn; 日本語 đã chọn từ trước
    expect(host.control.value).toEqual(['vi', 'en', 'de', 'ja']);
    expect(all().checked).toBe(true);

    await click(all());
    expect(host.control.value).toEqual(['ja']);
  });

  it('nút bỏ chọn trên chip: bỏ lựa chọn đó, focus về nút mở menu, ô đã chạm', async () => {
    const { host, q, toggle, click, chips } = await setup(['en', 'fr']);
    await click(q('.multi-select__chip-remove'));
    expect(host.control.value).toEqual(['fr']);
    expect(chips()).toEqual(['Français']);
    expect(document.activeElement).toBe(toggle);
    expect(host.control.touched).toBe(true);
  });

  it('đóng menu: xóa ô tìm, ô đã chạm', async () => {
    const { host, open, search, toggle, fixture, q } = await setup();
    await open();
    await search('eng');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(host.control.touched).toBe(true);
    await open();
    expect(q<HTMLInputElement>('.multi-select__search input')?.value).toBe('');
  });

  it('giá trị không có trong options: không hiện, bị bỏ ở lần chọn sau', async () => {
    const { host, fixture, chips, open, optionBox, click } = await setup([
      'vi',
      'en',
    ]);
    host.options.set(LANGUAGES.filter((l) => l.value !== 'vi'));
    await fixture.whenStable();
    expect(chips()).toEqual(['English']);

    await open();
    await click(optionBox('fr'));
    expect(host.control.value).toEqual(['en', 'fr']);
  });

  it('form khóa: khóa nút mở menu và nút bỏ chọn', async () => {
    const { host, fixture, toggle, q } = await setup(['en']);
    host.control.disable();
    await fixture.whenStable();
    expect(toggle.disabled).toBe(true);
    expect(q<HTMLButtonElement>('.multi-select__chip-remove')?.disabled).toBe(
      true,
    );
  });
});
