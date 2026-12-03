import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  signal,
} from '@angular/core';
import { UploadUrlPipe } from '../../pipes/upload-url.pipe';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

/** Chữ cái đầu của từ đầu và từ cuối: "Lê Minh Cường" → "LC", "Super Admin" → "SA", "An" → "A". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = Array.from(words[0])[0];
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : '';
  return (first + last).toLocaleUpperCase();
}

/**
 * Ảnh đại diện tròn (`.avatar`). Chưa có ảnh hoặc ảnh lỗi thì hiện chữ cái đầu (`.avatar--initials`).
 *
 * @example <app-avatar [name]="user.fullName" [src]="user.avatar" size="lg" />
 * @example Trong nút đã có aria-label (menu tài khoản): <app-avatar [name]="..." [src]="..." decorative />
 */
@Component({
  selector: 'app-avatar',
  imports: [UploadUrlPipe],
  template: `
    @if (showImage()) {
      <img
        class="avatar"
        [class.avatar--sm]="size() === 'sm'"
        [class.avatar--lg]="size() === 'lg'"
        [class.avatar--xl]="size() === 'xl'"
        [src]="src() | uploadUrl"
        [alt]="decorative() ? '' : name()"
        (error)="failedSrc.set(src())"
      />
    } @else {
      <span
        class="avatar avatar--initials"
        [class.avatar--sm]="size() === 'sm'"
        [class.avatar--lg]="size() === 'lg'"
        [class.avatar--xl]="size() === 'xl'"
        aria-hidden="true"
        >{{ initials() }}</span
      >
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarComponent {
  /** Họ tên: làm `alt` của ảnh và chữ cái đầu khi chưa có ảnh */
  readonly name = input.required<string>();
  /** `users.avatar` của API (đường dẫn trong uploads/ hoặc URL OAuth), `null` nếu chưa có */
  readonly src = input<string | null>(null);
  readonly size = input<AvatarSize>('md');
  /** Ảnh chỉ để trang trí (bên cạnh đã có tên, hoặc nút đã có aria-label): `alt=""` */
  readonly decorative = input(false, { transform: booleanAttribute });

  /** Ảnh tải lỗi (URL OAuth hết hạn, file đã xóa) thì về chữ cái đầu, đổi `src` thì thử lại */
  protected readonly failedSrc = signal<string | null>(null);
  protected readonly showImage = computed(() => {
    const src = this.src();
    return !!src && src !== this.failedSrc();
  });
  protected readonly initials = computed(() => initialsOf(this.name()));
}
