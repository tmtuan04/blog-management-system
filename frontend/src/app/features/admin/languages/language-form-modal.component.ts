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
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';
import { isApiError } from '../../../core/api';
import { errorKey } from '../../../core/i18n/error-key';
import { LanguageService } from '../../../core/i18n/language.service';
import { SubmitButtonComponent } from '../../../shared/components/submit-button/submit-button.component';
import {
  AppValidators,
  FieldErrorComponent,
  InvalidDirective,
  revealErrors,
  setServerErrors,
} from '../../../shared/forms';
import { AdminLanguage } from './admin-languages.models';
import { AdminLanguagesService } from './admin-languages.service';

/** 2 chữ cái thường theo ISO 639-1. Mã đúng dạng nhưng không có thật (`xx`) thì backend trả 400 */
export function languageCode(
  control: AbstractControl,
): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value.trim() : '';
  if (!value) return null;
  return /^[a-z]{2}$/.test(value) ? null : { pattern: true };
}

/**
 * Modal thêm / sửa ngôn ngữ (khối `language-form-dialog` và modal sửa của `html/admin/languages.html`).
 * Thêm: mã, tên, hoạt động. Sửa (truyền `language`): mã chỉ đọc, chỉ sửa tên.
 * Lưu xong đóng modal và trả `AdminLanguage` đã lưu; trang danh sách báo toast và tải lại.
 */
@Component({
  selector: 'app-language-form-modal',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    FieldErrorComponent,
    InvalidDirective,
    SubmitButtonComponent,
  ],
  templateUrl: './language-form-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageFormModalComponent {
  protected readonly modal = inject(NgbActiveModal);
  private readonly service = inject(AdminLanguagesService);
  private readonly languages = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);

  /** Có giá trị thì là sửa, không thì là thêm */
  readonly language = signal<AdminLanguage | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    code: ['', [AppValidators.required, languageCode]],
    name: ['', [AppValidators.required]],
    isActive: [true],
  });
  protected readonly saving = signal(false);
  /** Lỗi chung trong modal (`.alert-inline`): 429, lỗi 4xx không thuộc ô nào */
  protected readonly formError = signal<string | null>(null);

  protected readonly editing = computed(() => this.language() !== null);
  /** Chữ tĩnh của ngôn ngữ mới hiện bằng ngôn ngữ mặc định cho tới khi có file dịch */
  protected readonly fallbackName = computed(
    () => this.languages.defaultLanguage()?.name ?? '',
  );

  /** Gọi sau khi gán `language` để điền sẵn form sửa */
  open(language: AdminLanguage | null): void {
    this.language.set(language);
    if (language) {
      this.form.patchValue({ code: language.code, name: language.name });
    }
  }

  protected submit(formElement: HTMLFormElement): void {
    if (this.saving()) return;
    if (this.editing()) {
      // Mã không gửi khi sửa, không để lỗi của ô mã chặn nút Lưu
      if (this.form.controls.name.invalid) {
        revealErrors(this.form.controls.name, formElement);
        return;
      }
    } else if (!revealErrors(this.form, formElement)) {
      return;
    }
    const { code, name, isActive } = this.form.getRawValue();
    const current = this.language();
    const request$: Observable<AdminLanguage> = current
      ? this.service.update(current.id, { name: name.trim() })
      : this.service.create({
          code: code.trim(),
          name: name.trim(),
          isActive,
        });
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
    // Lỗi mạng, 5xx: toast của errorInterceptor. Lỗi không phải ApiError: không có mã để dịch
    if (!isApiError(err) || err.status === 0 || err.status >= 500) return;
    const code = this.form.controls.code;
    if (err.status === 409 && err.code === 'CONFLICT') {
      // Mã trùng: câu có tham số {{code}}, field-error lấy tham số từ giá trị lỗi
      code.setErrors({ codeTaken: { code: code.value.trim() } });
      code.markAsTouched();
      return;
    }
    if (err.code === 'VALIDATION_ERROR' && err.errors.length) {
      const { unmatched } = setServerErrors(this.form, err, {
        keys: { code: 'admin.languages.code_hint' },
      });
      if (!unmatched.length) return;
    }
    this.formError.set(errorKey(err.code));
  }
}
