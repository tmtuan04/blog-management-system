import {
  Directive,
  Injector,
  OnInit,
  Signal,
  computed,
  inject,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { NgControl } from '@angular/forms';
import { controlVersion, showsError } from './field-error.component';

/**
 * Gắn `.is-invalid` và `aria-invalid` lên ô nhập khi ô đã chạm (hoặc đã bấm gửi) mà sai, cùng lúc với
 * `field-error`. Dùng thay cho `[class.is-invalid]="..."` viết tay: tự cập nhật cả khi lỗi đến từ server.
 *
 * @example <input class="form-control" formControlName="email" appInvalid>
 */
@Directive({
  selector: '[appInvalid]',
  host: {
    '[class.is-invalid]': 'invalid()',
    '[attr.aria-invalid]': 'invalid() || null',
  },
})
export class InvalidDirective implements OnInit {
  private readonly ngControl = inject(NgControl);
  private readonly injector = inject(Injector);
  private readonly version = signal<Signal<number> | null>(null);

  protected readonly invalid = computed(() => {
    this.version()?.();
    const control = this.ngControl.control;
    return !!control && showsError(control);
  });

  // formControlName chỉ gắn control ở ngOnChanges: theo dõi từ ngOnInit
  ngOnInit(): void {
    const control = this.ngControl.control;
    this.version.set(
      runInInjectionContext(this.injector, () => controlVersion(() => control)),
    );
  }
}
