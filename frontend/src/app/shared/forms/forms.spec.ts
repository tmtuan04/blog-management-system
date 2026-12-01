import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { provideTranslateService } from '@ngx-translate/core';
import { ApiError } from '../../core/api';
import { FieldErrorComponent } from './field-error.component';
import { InvalidDirective } from './invalid.directive';
import { revealErrors, setServerErrors } from './server-errors';
import { AppValidators } from './validators';

function apiError(errors: { field: string; message: string }[]): ApiError {
  return { status: 400, code: 'VALIDATION_ERROR', message: 'x', errors };
}

describe('AppValidators', () => {
  const fb = new FormBuilder().nonNullable;

  it('required: chuỗi chỉ có khoảng trắng là rỗng', () => {
    expect(fb.control('   ', AppValidators.required).errors).toEqual({
      required: true,
    });
    expect(fb.control(' a ', AppValidators.required).errors).toBeNull();
  });

  it('email: rỗng bỏ qua, sai định dạng, quá 255 ký tự', () => {
    expect(fb.control('', AppValidators.email).errors).toBeNull();
    expect(fb.control('a@b', AppValidators.email).errors).toEqual({
      email: true,
    });
    expect(
      fb.control(' an@blog.local ', AppValidators.email).errors,
    ).toBeNull();
    expect(
      fb.control(`${'a'.repeat(250)}@b.com`, AppValidators.email).errors,
    ).toEqual({ email: true });
  });

  it('password: 8-72 ký tự, có cả chữ và số (như NewPasswordField của backend)', () => {
    for (const bad of [
      'abc12',
      'abcdefgh',
      '12345678',
      `a1${'x'.repeat(71)}`,
    ]) {
      expect(fb.control(bad, AppValidators.password).errors).toEqual({
        password: true,
      });
    }
    expect(fb.control('Password123', AppValidators.password).errors).toBeNull();
  });

  it('length: theo độ dài sau khi trim, lỗi kèm { min, max }', () => {
    const v = AppValidators.length(2, 150);
    expect(fb.control(' a ', v).errors).toEqual({
      length: { min: 2, max: 150 },
    });
    expect(fb.control('An', v).errors).toBeNull();
  });

  it('matchField: so với control anh em', () => {
    const form = fb.group({
      password: 'Password123',
      confirm: ['Password12', AppValidators.matchField('password')],
    });
    // Validator chạy lần đầu lúc control chưa gắn vào group; ô xác nhận đổi giá trị thì mới so được
    form.controls.confirm.updateValueAndValidity();
    expect(form.controls.confirm.errors).toEqual({ mismatch: true });
    form.controls.confirm.setValue('Password123');
    expect(form.controls.confirm.errors).toBeNull();
  });
});

describe('setServerErrors', () => {
  const fb = new FormBuilder().nonNullable;
  const makeForm = () =>
    fb.group({
      email: '',
      translation: fb.group({ title: '' }),
      names: fb.group({ vi: '', en: '' }),
      translations: fb.group({ en: fb.group({ title: '', content: '' }) }),
    });

  it('map field lồng nhau: translation.title, names.vi, translations.en.title', () => {
    const form = makeForm();
    const result = setServerErrors(
      form,
      apiError([
        { field: 'translation.title', message: 'Tiêu đề sai' },
        { field: 'names.vi', message: 'Thiếu tên' },
        { field: 'translations.en.title', message: 'Thiếu tiêu đề' },
      ]),
    );
    expect(result.matched).toEqual([
      'translation.title',
      'names.vi',
      'translations.en.title',
    ]);
    expect(result.unmatched).toEqual([]);
    expect(form.get('translation.title')!.errors).toEqual({
      server: { message: 'Tiêu đề sai' },
    });
    expect(form.get('names.vi')!.touched).toBe(true);
    // Tab "en" biết mình có lỗi qua group cha
    expect(form.get('translations.en')!.invalid).toBe(true);
    expect(form.get('names.en')!.valid).toBe(true);
  });

  it('field chỉ backend biết → key validation.* (Q5); không có key thì giữ câu backend', () => {
    const form = makeForm();
    setServerErrors(
      form,
      apiError([{ field: 'email', message: 'Email này đã được đăng ký.' }]),
      {
        keys: { email: 'validation.email_taken' },
      },
    );
    expect(form.controls.email.errors).toEqual({
      server: { key: 'validation.email_taken' },
    });
  });

  it('field không có control: trả về unmatched để component hiện thông báo chung', () => {
    const form = makeForm();
    const result = setServerErrors(
      form,
      apiError([{ field: 'slug', message: 'Trùng' }]),
    );
    expect(result.matched).toEqual([]);
    expect(result.unmatched).toEqual([{ field: 'slug', message: 'Trùng' }]);
  });

  it('path đổi tên field của backend sang control', () => {
    const form = makeForm();
    setServerErrors(form, apiError([{ field: 'title', message: 'x' }]), {
      path: (field) => `translation.${field}`,
    });
    expect(form.get('translation.title')!.hasError('server')).toBe(true);
  });

  it('sửa ô thì lỗi server mất, lỗi validator khác giữ nguyên', () => {
    const form = fb.group({ email: ['bad', AppValidators.email] });
    setServerErrors(form, apiError([{ field: 'email', message: 'x' }]));
    expect(form.controls.email.errors).toEqual({
      email: true,
      server: { message: 'x' },
    });
    form.controls.email.setValue('still-bad');
    expect(form.controls.email.errors).toEqual({ email: true });
    form.controls.email.setValue('an@blog.local');
    expect(form.controls.email.errors).toBeNull();
  });
});

@Component({
  imports: [ReactiveFormsModule, FieldErrorComponent, InvalidDirective],
  template: `
    <form #formEl [formGroup]="form">
      <input id="name" formControlName="fullName" appInvalid />
      <app-field-error
        [control]="form.controls.fullName"
        [messages]="{ length: 'validation.full_name' }"
      />
      <input id="email" formControlName="email" appInvalid />
      <app-field-error [control]="form.controls.email" />
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FormHostComponent {
  readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', [AppValidators.required, AppValidators.length(2, 150)]],
    email: ['', [AppValidators.required, AppValidators.email]],
  });
}

describe('field-error + appInvalid + revealErrors', () => {
  async function render() {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(FormHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const messages = () =>
      Array.from(el.querySelectorAll('.invalid-feedback')).map((e) =>
        e.textContent?.trim(),
      );
    return { fixture, el, form: fixture.componentInstance.form, messages };
  }

  it('chưa chạm thì không hiện lỗi', async () => {
    const { el, messages } = await render();
    expect(messages()).toEqual([]);
    expect(el.querySelector('#name')!.classList).not.toContain('is-invalid');
  });

  it('bấm gửi khi form sai: hiện lỗi mọi ô, focus ô lỗi đầu tiên', async () => {
    const { fixture, el, form, messages } = await render();
    form.controls.fullName.setValue('An');
    await fixture.whenStable(); // class ng-invalid trên ô cập nhật theo change detection
    const ok = revealErrors(form, el.querySelector('form')!);
    await fixture.whenStable();
    expect(ok).toBe(false);
    expect(messages()).toEqual(['validation.required']);
    expect(el.querySelector('#email')!.classList).toContain('is-invalid');
    expect(el.querySelector('#email')!.getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(el.querySelector('#name')!.classList).not.toContain('is-invalid');
    expect(document.activeElement?.id).toBe('email');
  });

  it('lỗi riêng theo messages; lỗi server hiện câu backend và tự cập nhật', async () => {
    const { fixture, el, form, messages } = await render();
    form.controls.fullName.setValue('A');
    form.controls.fullName.markAsTouched();
    await fixture.whenStable();
    expect(messages()).toEqual(['validation.full_name']);

    form.controls.fullName.setValue('Nguyễn Văn An');
    setServerErrors(
      form,
      apiError([{ field: 'email', message: 'Email này đã được đăng ký.' }]),
    );
    await fixture.whenStable();
    expect(messages()).toEqual(['Email này đã được đăng ký.']);
    expect(el.querySelector('#email')!.classList).toContain('is-invalid');
  });

  it('form hợp lệ: revealErrors trả true', async () => {
    const { el, form } = await render();
    form.setValue({ fullName: 'An', email: 'an@blog.local' });
    expect(revealErrors(form, el.querySelector('form')!)).toBe(true);
  });
});
