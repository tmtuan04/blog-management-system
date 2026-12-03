import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { map, of, startWith, switchMap } from 'rxjs';
import { ServerFieldError } from './server-errors';

/** Câu mặc định theo tên lỗi (`validation.*` có sẵn từ phase 2, khớp DTO backend) */
export const FIELD_ERROR_KEYS: Record<string, string> = {
  required: 'validation.required',
  email: 'validation.email',
  password: 'validation.password_weak',
  mismatch: 'validation.password_mismatch',
};

interface Shown {
  key?: string;
  params?: Record<string, unknown>;
  text?: string;
}

/** Ô có hiện lỗi không: đã chạm (hoặc đã bấm gửi, `markAllAsTouched`) và không hợp lệ */
export function showsError(control: AbstractControl): boolean {
  return control.invalid && control.touched;
}

/** Signal đổi mỗi khi control đổi giá trị, trạng thái, touched (gồm cả `setErrors` của setServerErrors) */
export function controlVersion(
  control: () => AbstractControl | null | undefined,
) {
  let version = 0;
  return toSignal(
    toObservable(computed(control)).pipe(
      switchMap((c) => (c ? c.events.pipe(startWith(null)) : of(null))),
      map(() => ++version),
    ),
    { initialValue: 0 },
  );
}

/**
 * Câu lỗi dưới một ô nhập (`.invalid-feedback` của phase 2), lỗi đầu tiên của control.
 * Lỗi server (setServerErrors) hiện trước; không có key dịch thì hiện câu của backend.
 *
 * @example
 * <input formControlName="fullName" appInvalid aria-describedby="fullNameError">
 * <app-field-error id="fullNameError" [control]="form.controls.fullName"
 *   [messages]="{ length: 'validation.full_name' }" />
 */
@Component({
  selector: 'app-field-error',
  imports: [TranslatePipe],
  template: `
    @if (shown(); as error) {
      <!-- d-block: thẻ host chen giữa nên selector ".is-invalid ~ .invalid-feedback" của Bootstrap không khớp -->
      <div class="invalid-feedback d-block">
        @if (error.key) {
          {{ error.key | translate: error.params }}
        } @else {
          {{ error.text }}
        }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldErrorComponent {
  readonly control = input.required<AbstractControl>();
  /** Câu riêng theo tên lỗi, ghi đè FIELD_ERROR_KEYS. Tham số dịch là giá trị lỗi (`{ min, max }`) */
  readonly messages = input<Record<string, string>>({});

  private readonly version = controlVersion(() => this.control());

  protected readonly shown = computed<Shown | null>(() => {
    this.version();
    const control = this.control();
    if (!showsError(control)) return null;
    return pick(control.errors, this.messages());
  });
}

function pick(
  errors: ValidationErrors | null,
  messages: Record<string, string>,
): Shown | null {
  if (!errors) return null;
  const server = errors['server'] as ServerFieldError | undefined;
  if (server)
    return server.key ? { key: server.key } : { text: server.message };
  for (const [name, value] of Object.entries(errors)) {
    const key = messages[name] ?? FIELD_ERROR_KEYS[name];
    if (!key) continue;
    const params =
      value && typeof value === 'object'
        ? (value as Record<string, unknown>)
        : undefined;
    return { key, params };
  }
  return null;
}
