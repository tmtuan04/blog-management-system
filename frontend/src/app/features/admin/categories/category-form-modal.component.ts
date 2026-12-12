import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  FormRecord,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';
import { isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { LanguageService } from '../../../core/i18n/language.service';
import { Language } from '../../../core/models/language.model';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
  setServerErrors,
} from '../../../shared/forms';
import {
  AdminCategory,
  CATEGORY_NAME_MAX,
  CATEGORY_NAME_MIN,
} from './admin-categories.models';
import { AdminCategoriesService } from './admin-categories.service';

/**
 * Tên ngôn ngữ mặc định bắt buộc (UC15). Lỗi `defaultRequired: { language }`: giá trị lỗi là tham số dịch
 * của `validation.category_name_default_required` ("... ({{language}})").
 */
export function defaultNameRequired(language: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = typeof control.value === 'string' ? control.value : '';
    return value.trim() ? null : { defaultRequired: { language } };
  };
}

/**
 * Modal thêm / sửa danh mục (khối `category-form-dialog` của `html/admin/categories.html`): mỗi ngôn ngữ
 * đang hoạt động một ô tên, ô của ngôn ngữ mặc định bắt buộc. Sửa thì điền sẵn tên và hiện slug hiện tại.
 * Lưu xong đóng modal và trả `AdminCategory` đã lưu; trang danh sách báo toast và tải lại.
 */
@Component({
  selector: 'app-category-form-modal',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './category-form-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryFormModalComponent {
  protected readonly modal = inject(NgbActiveModal);
  private readonly service = inject(AdminCategoriesService);
  private readonly languageService = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);

  /** Có giá trị thì là sửa, không thì là thêm */
  readonly category = signal<AdminCategory | null>(null);
  /** Ngôn ngữ đang hoạt động (mặc định đứng đầu), mỗi ngôn ngữ một ô tên */
  protected readonly languages = signal<Language[]>([]);

  protected readonly form = new FormGroup({
    names: new FormRecord<FormControl<string>>({}),
  });
  protected readonly saving = signal(false);
  /** Lỗi chung trong modal (`.alert-inline`): 429, 404, lỗi 4xx không thuộc ô nào */
  protected readonly formError = signal<string | null>(null);

  protected readonly editing = computed(() => this.category() !== null);
  protected readonly nameMax = CATEGORY_NAME_MAX;

  protected readonly messages = {
    defaultRequired: 'validation.category_name_default_required',
    length: 'validation.category_name_length',
  };

  /** Gọi sau khi mở modal: dựng ô tên theo ngôn ngữ đang hoạt động, điền sẵn khi sửa */
  open(category: AdminCategory | null): void {
    this.category.set(category);
    const languages = this.languageService.languages();
    this.languages.set(languages);
    const names = this.form.controls.names;
    for (const language of languages) {
      const validators = [
        AppValidators.length(CATEGORY_NAME_MIN, CATEGORY_NAME_MAX),
      ];
      if (language.isDefault) {
        validators.unshift(defaultNameRequired(language.name));
      }
      const value =
        category?.translations.find((t) => t.code === language.code)?.name ??
        '';
      names.addControl(
        language.code,
        new FormControl(value, { nonNullable: true, validators }),
      );
    }
  }

  /** Slug hiện tại của một ngôn ngữ (chỉ khi sửa và ngôn ngữ đó đã có tên) */
  protected slugOf(code: string): string | null {
    return (
      this.category()?.translations.find((t) => t.code === code)?.slug ?? null
    );
  }

  protected control(code: string): FormControl<string> {
    return this.form.controls.names.controls[code];
  }

  protected submit(formElement: HTMLFormElement): void {
    if (this.saving()) return;
    if (!revealErrors(this.form, formElement)) return;
    // Gửi cả ô trống (`''`): khi sửa, ô trống nghĩa là xóa tên ở ngôn ngữ đó. Ngôn ngữ đã tắt không có ô
    // nên không có trong body, backend giữ nguyên tên của nó.
    const names: Record<string, string> = {};
    for (const [code, control] of Object.entries(
      this.form.controls.names.controls,
    )) {
      names[code] = control.value.trim();
    }
    const current = this.category();
    const request$: Observable<AdminCategory> = current
      ? this.service.update(current.id, { names })
      : this.service.create({ names });
    this.saving.set(true);
    this.formError.set(null);
    request$
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) => this.modal.close(saved),
        error: (err: unknown) => this.onError(err),
      });
  }

  private onError(err: unknown): void {
    // Lỗi mạng, 5xx: toast của errorInterceptor
    if (!isApiError(err) || err.status === 0 || err.status >= 500) return;
    if (err.code === 'VALIDATION_ERROR' && err.errors.length) {
      // Field dạng `names.vi` đi thẳng vào control tương ứng
      const { unmatched } = setServerErrors(this.form, err);
      if (!unmatched.length) return;
    }
    this.formError.set(errorKey(err.code));
  }
}
