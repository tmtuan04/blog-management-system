import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, finalize } from 'rxjs';
import { LanguageService } from '../../../core/i18n/language.service';
import {
  IMAGE_ACCEPT,
  ImageUploadError,
  UploadService,
  checkImageFile,
  imageFileError,
  imageUploadFailure,
} from '../../../core/upload/upload.service';
import { UploadUrlPipe } from '../../pipes/upload-url.pipe';
import { ImageCropService } from './image-crop.service';

let nextId = 0;

/**
 * Chọn ảnh thumbnail có xem trước (`thumb-upload` của phase 2, `html/admin/post-create.html`), UC13.
 * docs/phase-4-frontend.md mục 3.8 (UploadService dùng chung với rich-text-editor).
 *
 * Là form control: giá trị là đường dẫn `uploads/images/<uuid>.<đuôi>` trả về từ `POST /uploads/images`,
 * `null` khi chưa có ảnh hoặc bấm "Xóa ảnh". Chọn file (bấm hoặc kéo thả): kiểm tra đuôi và dung lượng,
 * mở hộp cắt ảnh 3:2 (`ImageCropService`), bấm "Dùng ảnh này" thì tải ảnh đã cắt lên; hủy thì giữ ảnh cũ.
 * "Cắt lại" (khi đã có ảnh): tải ảnh đang dùng về (`UploadService.loadImage`), mở cùng hộp cắt, ảnh cắt được
 * tải lên thành file mới; file cũ vẫn còn trên server.
 * Lỗi chọn / tải ảnh hiện ngay dưới khung, không có toast.
 * `uploading()` cho màn biết ảnh còn đang tải (khóa nút Lưu).
 *
 * Nhãn của ô do màn đặt (câu phụ khác nhau: "không bắt buộc" khi tạo, "dùng chung mọi ngôn ngữ" khi sửa),
 * id của nhãn truyền vào `labelledBy`. Lỗi của backend cho field `thumbnail` hiện bằng `app-field-error`.
 *
 * @example
 * <span class="form-label d-block" id="postThumbnailLabel">...</span>
 * <app-thumb-upload formControlName="thumbnail" inputId="postThumbnail" labelledBy="postThumbnailLabel" />
 */
@Component({
  selector: 'app-thumb-upload',
  imports: [TranslatePipe, UploadUrlPipe],
  host: { class: 'd-block' },
  template: `
    <!-- Input đứng ngay trước khung kéo thả: viền focus của SCSS dùng ".thumb-upload__input:focus-visible + .thumb-upload__drop" -->
    <input
      #fileInput
      type="file"
      class="thumb-upload__input visually-hidden"
      [id]="inputId()"
      [accept]="accept"
      [disabled]="locked()"
      [attr.aria-labelledby]="labelledBy() ?? null"
      [attr.aria-describedby]="error() ? errorId() : null"
      [attr.aria-invalid]="error() ? 'true' : null"
      (change)="onFileSelected(fileInput)"
    />

    @if (value(); as path) {
      <div class="thumb-upload__preview">
        <img
          [src]="path | uploadUrl"
          [alt]="'admin.post_form.thumbnail_preview' | translate"
        />
        <div class="thumb-upload__actions">
          <label
            class="btn btn-outline-secondary btn-sm"
            [class.disabled]="locked()"
            [attr.for]="inputId()"
            >{{ 'admin.post_form.thumbnail_change' | translate }}</label
          >
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm"
            [disabled]="locked()"
            (click)="recrop()"
          >
            {{ 'admin.post_form.thumbnail_recrop' | translate }}
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm"
            [attr.aria-label]="'admin.post_form.thumbnail_remove' | translate"
            [disabled]="locked()"
            (click)="remove()"
          >
            <i class="bi bi-trash3" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    } @else {
      <label
        class="thumb-upload__drop"
        [class.is-invalid]="!!error()"
        [attr.for]="inputId()"
        (dragover)="onDragOver($event)"
        (drop)="onDrop($event)"
      >
        <i class="bi bi-cloud-arrow-up" aria-hidden="true"></i>
        <span class="thumb-upload__title">{{
          'admin.post_form.thumbnail_drop' | translate
        }}</span>
        <span class="thumb-upload__hint">{{
          'admin.post_form.thumbnail_hint' | translate
        }}</span>
      </label>
    }

    @if (uploading()) {
      <div class="d-flex align-items-center gap-2 mt-2 text-meta">
        <span
          class="spinner-border spinner-border-sm"
          aria-hidden="true"
        ></span>
        <span role="status"
          >{{ 'admin.editor.uploading' | translate }} {{ percent() }}%</span
        >
        <div
          class="progress flex-grow-1"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          [attr.aria-label]="'admin.editor.upload_progress' | translate"
          [attr.aria-valuenow]="percent()"
        >
          <div class="progress-bar" [style.width.%]="percent()"></div>
        </div>
      </div>
    }

    @if (error(); as e) {
      <div class="invalid-feedback d-block" role="alert" [id]="errorId()">
        {{ e.key | translate: e.params }}
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThumbUploadComponent implements ControlValueAccessor {
  /** Id của `<input type="file">` (nút "Đổi ảnh" và khung kéo thả là `<label for>` của nó) */
  readonly inputId = input(`thumb-upload-${++nextId}`);
  /** Id của nhãn ô ảnh do màn đặt */
  readonly labelledBy = input<string>();

  protected readonly accept = IMAGE_ACCEPT;
  protected readonly errorId = computed(() => `${this.inputId()}-error`);

  private readonly uploads = inject(UploadService);
  private readonly cropper = inject(ImageCropService);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngControl = inject(NgControl, {
    self: true,
    optional: true,
  });

  /** Đường dẫn ảnh đang chọn */
  protected readonly value = signal<string | null>(null);
  private readonly disabled = signal(false);
  private readonly pending = signal(false);
  /** Đang tải ảnh đang dùng về để cắt lại */
  private readonly loading = signal(false);
  /** Ảnh đang tải lên: lưu lúc này thì bài chưa có ảnh mới */
  readonly uploading = this.pending.asReadonly();
  protected readonly percent = signal(0);
  protected readonly error = signal<ImageUploadError | null>(null);

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private upload?: Subscription;
  /** Màn đã đóng trong lúc hộp cắt ảnh còn mở: không tải ảnh lên nữa */
  private destroyed = false;

  constructor() {
    if (this.ngControl) this.ngControl.valueAccessor = this;
    this.destroyRef.onDestroy(() => (this.destroyed = true));
  }

  /** Không cho chọn ảnh khác khi form khóa, đang tải một ảnh lên, hoặc đang lấy ảnh về để cắt lại */
  protected locked(): boolean {
    return this.disabled() || this.pending() || this.loading();
  }

  writeValue(value: string | null | undefined): void {
    this.value.set(value ?? null);
    this.error.set(null);
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected onFileSelected(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // Xóa để chọn lại đúng file đó (sau khi lỗi) vẫn có sự kiện change
    input.value = '';
    if (file) void this.choose(file);
  }

  protected onDragOver(event: DragEvent): void {
    // Không chặn thì trình duyệt mở file ảnh thay cho trang
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file && !this.locked()) void this.choose(file);
  }

  protected remove(): void {
    this.upload?.unsubscribe();
    this.value.set(null);
    this.error.set(null);
    this.onChange(null);
    this.onTouched();
  }

  /**
   * "Cắt lại": lấy ảnh đang dùng về rồi đi tiếp như khi chọn file (kiểm tra, hộp cắt, tải lên).
   * Không lấy được (file đã mất, lỗi mạng) thì báo dưới khung, giữ ảnh cũ.
   */
  protected recrop(): void {
    const path = this.value();
    if (!path || this.locked()) return;
    this.onTouched();
    this.error.set(null);
    this.loading.set(true);
    this.uploads
      .loadImage(path)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (file) => void this.choose(file),
        error: () =>
          this.error.set({ key: 'admin.post_form.thumbnail_load_failed' }),
      });
  }

  private async choose(file: File): Promise<void> {
    this.onTouched();
    this.error.set(null);
    if (this.showFileProblem(file)) return;

    const result = await this.cropper.crop(file);
    if (this.destroyed) return;
    if (result.status === 'cancelled') return;
    if (result.status === 'unreadable') {
      this.error.set(imageFileError('type', file, this.language.uiLang()));
      return;
    }
    // Ảnh cắt từ PNG lớn vẫn có thể quá 2MB: kiểm tra lại trước khi gửi
    if (this.showFileProblem(result.file)) return;
    this.send(result.file);
  }

  /** Hiện lỗi đuôi / dung lượng nếu có, trả `true` khi file không gửi được */
  private showFileProblem(file: File): boolean {
    const problem = checkImageFile(file);
    if (problem) {
      this.error.set(imageFileError(problem, file, this.language.uiLang()));
    }
    return !!problem;
  }

  private send(file: File): void {
    this.upload?.unsubscribe();
    this.percent.set(0);
    this.pending.set(true);
    this.upload = this.uploads
      .uploadImage(file)
      .pipe(
        finalize(() => this.pending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (event) => {
          if (event.type === 'progress') {
            this.percent.set(event.percent);
            return;
          }
          this.value.set(event.image.path);
          this.onChange(event.image.path);
        },
        error: (err: unknown) => this.error.set(imageUploadFailure(err, file)),
      });
  }
}
