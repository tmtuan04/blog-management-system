import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import {
  NgbDropdown,
  NgbDropdownMenu,
  NgbDropdownToggle,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';

/** Một lựa chọn: `value` vào giá trị form, `label` là chữ hiện (đã dịch hoặc lấy từ CSDL) */
export interface MultiSelectOption {
  value: string;
  label: string;
}

/** Bỏ dấu, chữ thường để gõ "tieng" vẫn tìm được "Tiếng Việt" (như `html/js/multi-select.js`) */
export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

let nextId = 0;

/**
 * Ô chọn nhiều dạng dropdown có tìm kiếm (`multi-select` của phase 2, ô "Bản dịch" ở
 * `html/admin/post-create.html`; hành vi theo `html/js/multi-select.js`).
 *
 * Là form control: giá trị là mảng `value` đã chọn, luôn theo thứ tự của `options`. Giá trị không có trong
 * `options` không hiện và bị bỏ ở lần chọn tiếp theo (màn tự bỏ khỏi form khi đổi `options`).
 *
 * - Khung hiện tối đa `maxChips` chip (ít hơn nếu khung không đủ một dòng), phần còn lại gộp thành "+N"
 *   (`title` là tên các lựa chọn bị gộp); chọn hết và nhiều hơn `maxChips` thì hiện "Tất cả (N <countUnit>)".
 * - Menu: ô tìm (không phân biệt hoa/thường và dấu), "Chọn tất cả" (chọn / bỏ các lựa chọn đang hiện sau khi lọc),
 *   danh sách checkbox, dòng `noMatch` khi không khớp. Mở menu thì focus ô tìm; đóng thì xóa ô tìm.
 *
 * Nhãn của ô do màn đặt, id của nhãn truyền vào `labelledBy`. Chữ là key dịch truyền vào.
 *
 * @example
 * <span class="form-label d-block" id="postTranslationsLabel">...</span>
 * <app-multi-select formControlName="translationCodes" [options]="languageOptions()"
 *   labelledBy="postTranslationsLabel" placeholder="admin.post_form.translation_placeholder"
 *   searchLabel="admin.post_form.translation_search" noMatch="admin.post_form.translation_no_match"
 *   countUnit="admin.post_form.translation_count" />
 */
@Component({
  selector: 'app-multi-select',
  imports: [TranslatePipe, NgbDropdown, NgbDropdownToggle, NgbDropdownMenu],
  host: { class: 'd-block' },
  template: `
    <div
      class="multi-select dropdown"
      ngbDropdown
      #dropdown="ngbDropdown"
      autoClose="outside"
      placement="bottom-start"
      (openChange)="onOpenChange($event)"
    >
      <div class="multi-select__field form-select" #field>
        <span class="multi-select__value" [id]="valueId">
          @if (selected().length === 0) {
            <span class="multi-select__placeholder">{{
              placeholder() | translate
            }}</span>
          } @else if (showSummary()) {
            <span class="multi-select__summary"
              >{{ 'common.all' | translate }} ({{ selected().length }}
              {{ countUnit() | translate }})</span
            >
          } @else {
            <span class="multi-select__chips" #chips>
              @for (option of chipOptions(); track option.value) {
                <span class="multi-select__chip">
                  <span data-chip-label>{{ option.label }}</span>
                  <button
                    type="button"
                    class="multi-select__chip-remove"
                    [disabled]="disabled()"
                    (click)="deselect(option.value)"
                  >
                    <i class="bi bi-x" aria-hidden="true"></i>
                    <span class="visually-hidden"
                      >{{ 'common.deselect' | translate }}
                      {{ option.label }}</span
                    >
                  </button>
                </span>
              }
              @if (restOptions().length) {
                <span class="multi-select__more" [title]="restTitle()"
                  >+{{ restOptions().length }}</span
                >
              }
            </span>
          }
        </span>
        <!-- Nút phủ kín khung, không có chữ: tên đọc từ nhãn ô và giá trị đang chọn qua aria-labelledby (như phase 2) -->
        <!-- eslint-disable-next-line @angular-eslint/template/elements-content -->
        <button
          #toggle
          type="button"
          class="multi-select__toggle"
          ngbDropdownToggle
          [disabled]="disabled()"
          [attr.aria-labelledby]="toggleLabelledBy()"
        ></button>

        <div class="multi-select__menu" ngbDropdownMenu>
          <div class="multi-select__search">
            <div class="search-input">
              <i class="bi bi-search search-input__icon" aria-hidden="true"></i>
              <input
                #search
                type="search"
                class="form-control form-control-sm search-input__control"
                [placeholder]="searchLabel() | translate"
                [attr.aria-label]="searchLabel() | translate"
                [value]="query()"
                (input)="query.set(search.value)"
                (keydown.enter)="$event.preventDefault()"
              />
            </div>
          </div>
          @if (shown().length) {
            <div class="form-check multi-select__all">
              <input
                class="form-check-input"
                type="checkbox"
                [id]="id + '-all'"
                [checked]="allShownSelected()"
                [indeterminate]="someShownSelected()"
                (change)="toggleShown($any($event.target).checked)"
              />
              <label class="form-check-label" [for]="id + '-all'">{{
                'common.select_all' | translate
              }}</label>
            </div>
          }
          <div
            class="multi-select__options"
            role="group"
            [attr.aria-labelledby]="labelledBy() ?? null"
          >
            @for (option of shown(); track option.value) {
              <div class="form-check multi-select__option">
                <input
                  class="form-check-input"
                  type="checkbox"
                  [id]="id + '-' + option.value"
                  [value]="option.value"
                  [checked]="isSelected(option.value)"
                  (change)="
                    setSelected(option.value, $any($event.target).checked)
                  "
                />
                <label
                  class="form-check-label"
                  [for]="id + '-' + option.value"
                  >{{ option.label }}</label
                >
              </div>
            }
          </div>
          @if (!shown().length) {
            <p class="multi-select__empty">{{ noMatch() | translate }}</p>
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MultiSelectComponent implements ControlValueAccessor {
  readonly options = input.required<readonly MultiSelectOption[]>();
  /** Số chip tối đa trên khung (phase 2: `data-max-chips`, mặc định 3) */
  readonly maxChips = input(3);
  /** Id của nhãn ô do màn đặt */
  readonly labelledBy = input<string>();
  /** Key dịch: chữ gợi ý khi chưa chọn */
  readonly placeholder = input.required<string>();
  /** Key dịch: placeholder và `aria-label` của ô tìm */
  readonly searchLabel = input.required<string>();
  /** Key dịch: dòng khi không lựa chọn nào khớp ô tìm */
  readonly noMatch = input.required<string>();
  /** Key dịch: đơn vị trong "Tất cả (N ...)", ví dụ "ngôn ngữ" */
  readonly countUnit = input.required<string>();

  protected readonly id = `multi-select-${++nextId}`;
  protected readonly valueId = `${this.id}-value`;

  private readonly ngControl = inject(NgControl, {
    self: true,
    optional: true,
  });
  private readonly destroyRef = inject(DestroyRef);
  private readonly fieldRef =
    viewChild.required<ElementRef<HTMLElement>>('field');
  private readonly chipsRef = viewChild<ElementRef<HTMLElement>>('chips');
  private readonly toggleRef =
    viewChild.required<ElementRef<HTMLButtonElement>>('toggle');
  private readonly searchRef =
    viewChild.required<ElementRef<HTMLInputElement>>('search');

  private readonly value = signal<readonly string[]>([]);
  protected readonly disabled = signal(false);
  protected readonly query = signal('');
  private onChange: (value: string[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  /** Lựa chọn đang chọn, theo thứ tự `options` */
  protected readonly selected = computed(() => {
    const value = new Set(this.value());
    return this.options().filter((option) => value.has(option.value));
  });

  protected readonly shown = computed(() => {
    const query = normalizeSearch(this.query());
    return query
      ? this.options().filter((option) =>
          normalizeSearch(option.label).includes(query),
        )
      : this.options();
  });

  private readonly shownSelectedCount = computed(() => {
    const value = new Set(this.value());
    return this.shown().filter((option) => value.has(option.value)).length;
  });
  protected readonly allShownSelected = computed(
    () =>
      this.shown().length > 0 &&
      this.shownSelectedCount() === this.shown().length,
  );
  protected readonly someShownSelected = computed(
    () =>
      this.shownSelectedCount() > 0 &&
      this.shownSelectedCount() < this.shown().length,
  );

  protected readonly showSummary = computed(
    () =>
      this.selected().length > this.maxChips() &&
      this.selected().length === this.options().length,
  );

  /** Chiều rộng khung: đổi thì tính lại số chip vừa một dòng */
  private readonly fieldWidth = signal(0);
  /**
   * Số chip tối đa vừa một dòng, đo sau khi vẽ (như phase 2 đo `scrollWidth`).
   * Về "không giới hạn" mỗi khi lựa chọn hoặc chiều rộng khung đổi, rồi giảm dần đến khi vừa.
   */
  private readonly fitLimit = linkedSignal({
    source: () => ({ selected: this.selected(), width: this.fieldWidth() }),
    computation: () => Number.POSITIVE_INFINITY,
  });
  private readonly chipCount = computed(() =>
    Math.min(this.maxChips(), this.fitLimit()),
  );
  protected readonly chipOptions = computed(() =>
    this.selected().slice(0, this.chipCount()),
  );
  protected readonly restOptions = computed(() =>
    this.selected().slice(this.chipCount()),
  );
  protected readonly restTitle = computed(() =>
    this.restOptions()
      .map((option) => option.label)
      .join(', '),
  );

  protected readonly toggleLabelledBy = computed(() =>
    [this.labelledBy(), this.valueId].filter(Boolean).join(' '),
  );

  constructor() {
    if (this.ngControl) this.ngControl.valueAccessor = this;

    // Khung chỉ cao một dòng: chip cuối không vừa thì gộp vào "+N", giữ lại ít nhất một chip
    afterRenderEffect({
      read: () => {
        const count = this.chipCount();
        const chips = this.chipsRef()?.nativeElement;
        if (!chips || chips.clientWidth === 0) return;
        if (chips.scrollWidth > chips.clientWidth && count > 1) {
          this.fitLimit.set(count - 1);
        }
      },
    });

    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) =>
        this.fieldWidth.set(Math.round(entry.contentRect.width)),
      );
      observer.observe(this.fieldRef().nativeElement);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  writeValue(value: readonly string[] | null | undefined): void {
    this.value.set(value ?? []);
  }

  registerOnChange(fn: (value: string[]) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected isSelected(value: string): boolean {
    return this.value().includes(value);
  }

  protected setSelected(value: string, checked: boolean): void {
    this.update((set) => (checked ? set.add(value) : set.delete(value)));
  }

  /** "Chọn tất cả": chọn hoặc bỏ mọi lựa chọn đang hiện (sau khi lọc) */
  protected toggleShown(checked: boolean): void {
    const shown = this.shown().map((option) => option.value);
    this.update((set) =>
      shown.forEach((value) => (checked ? set.add(value) : set.delete(value))),
    );
  }

  /** Nút bỏ chọn trên chip. Chip vừa bấm bị xóa khỏi trang nên đưa focus về nút mở menu */
  protected deselect(value: string): void {
    this.setSelected(value, false);
    this.onTouched();
    this.toggleRef().nativeElement.focus();
  }

  protected onOpenChange(open: boolean): void {
    if (open) {
      // Menu vừa hiện: chờ vẽ xong mới đặt focus được
      setTimeout(() => this.searchRef().nativeElement.focus());
      return;
    }
    this.query.set('');
    this.onTouched();
  }

  private update(change: (set: Set<string>) => void): void {
    const set = new Set(this.value());
    change(set);
    const next = this.options()
      .map((option) => option.value)
      .filter((value) => set.has(value));
    this.value.set(next);
    this.onChange(next);
  }
}
