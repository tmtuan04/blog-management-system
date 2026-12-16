import {
  AbstractControl,
  FormControl,
  FormGroup,
  FormRecord,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { distinctUntilChanged, skip, startWith } from 'rxjs';
import { AppValidators } from '../../../shared/forms';
import {
  AdminPage,
  AdminPageTranslation,
  SavePage,
} from './admin-pages.models';

/** Giống `PAGE_TITLE_MIN`, `PAGE_TITLE_MAX` của backend */
const TITLE_MIN = 2;
export const TITLE_MAX = 255;

export type PageTranslationForm = FormGroup<{
  title: FormControl<string>;
  content: FormControl<string>;
}>;

export type PageEditForm = FormGroup<{
  isVisible: FormControl<boolean>;
  /** Theo mã ngôn ngữ, khớp field lỗi `translations.<code>.<field>` của backend */
  translations: FormRecord<PageTranslationForm>;
}>;

type Messages = Record<'title' | 'content', Record<string, string>>;

/** Câu lỗi của tab ngôn ngữ mặc định: bắt buộc cả hai ô */
const DEFAULT_MESSAGES: Messages = {
  title: {
    required: 'validation.page_title_length',
    length: 'validation.page_title_length',
  },
  content: { required: 'validation.page_content_required' },
};

/** Câu lỗi của tab ngôn ngữ khác: điền đủ cả hai hoặc để trống cả hai */
const OPTIONAL_MESSAGES: Messages = {
  title: {
    pair: 'validation.page_translation_pair',
    length: 'validation.page_translation_title_length',
  },
  content: { pair: 'validation.page_translation_pair' },
};

export function pageMessages(isDefault: boolean): Messages {
  return isDefault ? DEFAULT_MESSAGES : OPTIONAL_MESSAGES;
}

const isBlank = (control: AbstractControl | null | undefined): boolean =>
  !String(control?.value ?? '').trim();

/** Ô trống trong khi ô `sibling` của cùng tab đã điền. Lỗi `pair` */
function pairedWith(sibling: string): ValidatorFn {
  return (control): ValidationErrors | null =>
    isBlank(control) && !isBlank(control.parent?.get(sibling))
      ? { pair: true }
      : null;
}

/** `source` đổi giá trị thì kiểm tra lại `target`. Chỉ theo giá trị mới nên hai chiều không lặp vô hạn */
function revalidateOnChange(
  source: FormControl<string>,
  target: FormControl<string>,
): void {
  source.valueChanges
    .pipe(startWith(source.value), distinctUntilChanged(), skip(1))
    .subscribe(() => target.updateValueAndValidity());
}

function translationGroup(tab: AdminPageTranslation): PageTranslationForm {
  const control = (value: string, validators: ValidatorFn[]) =>
    new FormControl(value, { nonNullable: true, validators });
  const length = AppValidators.length(TITLE_MIN, TITLE_MAX);

  if (tab.isDefault) {
    return new FormGroup({
      title: control(tab.title, [AppValidators.required, length]),
      content: control(tab.content, [AppValidators.required]),
    });
  }
  const group = new FormGroup({
    title: control(tab.title, [pairedWith('content'), length]),
    content: control(tab.content, [pairedWith('title')]),
  });
  const { title, content } = group.controls;
  revalidateOnChange(title, content);
  revalidateOnChange(content, title);
  return group;
}

export function pageEditForm(page: AdminPage): PageEditForm {
  return new FormGroup({
    isVisible: new FormControl(page.isVisible, { nonNullable: true }),
    translations: new FormRecord<PageTranslationForm>(
      Object.fromEntries(
        page.translations.map((tab) => [tab.code, translationGroup(tab)]),
      ),
    ),
  });
}

export function toSavePage(form: PageEditForm): SavePage {
  const { isVisible, translations } = form.getRawValue();
  return {
    isVisible,
    translations: Object.entries(translations).map(([code, tab]) => ({
      code,
      title: tab.title.trim(),
      content: tab.content,
    })),
  };
}

/**
 * Key dịch cho lỗi field của backend (Q5), phòng khi backend từ chối điều frontend cho qua, ví dụ nội dung
 * chỉ có thẻ bị lọc bỏ.
 */
export function serverErrorKeys(
  page: AdminPage,
  form: PageEditForm,
): Record<string, string> {
  const keys: Record<string, string> = {};
  for (const { code, isDefault } of page.translations) {
    const messages = pageMessages(isDefault);
    const titleBlank = isBlank(form.get(['translations', code, 'title']));
    keys[`translations.${code}.title`] =
      messages.title[titleBlank && !isDefault ? 'pair' : 'length'];
    keys[`translations.${code}.content`] =
      messages.content[isDefault ? 'required' : 'pair'];
  }
  return keys;
}
