import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';
import { RichTextEditorComponent } from '../../../shared/components/rich-text-editor/rich-text-editor.component';
import {
  AppValidators,
  FieldErrorComponent,
  revealErrors,
} from '../../../shared/forms';

/** Nội dung có đủ định dạng của thanh công cụ (theo bài mẫu trong html/admin/post-create.html) */
const SAMPLE = `<p>Tháng mười, Hà Giang bắt đầu vào mùa hoa tam giác mạch. Chúng tôi xuất phát từ Hà Nội lúc 9 giờ tối và tỉnh dậy giữa <strong>những con đèo phủ sương</strong>.</p>
<h2>Ngày đầu: Quản Bạ và Yên Minh</h2>
<p>Cổng trời Quản Bạ là điểm dừng đầu tiên. Từ đây nhìn xuống, <em>núi Đôi</em> hiện ra giữa thung lũng. Đường đi Yên Minh <u>nhiều khúc cua tay áo</u>.</p>
<h3>Cần chuẩn bị gì</h3>
<ul><li><p>Áo khoác gió.</p></li><li><p>Giấy phép lái xe.</p></li></ul>
<h3>Lịch trình gợi ý</h3>
<ol><li><p>Hà Nội → Hà Giang.</p></li><li><p>Hà Giang → Đồng Văn.</p></li></ol>
<blockquote><p>Đi chậm thôi, con đèo nào cũng đẹp hơn khi mình dừng lại nhìn nó.</p></blockquote>
<p>Xem thêm ở <a href="https://angular.dev">trang hướng dẫn</a>.</p>`;

/**
 * MÀN THỬ TẠM của việc A4 (docs/phase-4-frontend.md mục 8.3): để review `app-rich-text-editor` trên trình duyệt.
 * XÓA TRƯỚC KHI MERGE (thư mục này và route `admin/editor-demo` trong app.routes.ts).
 * Chữ viết thẳng tiếng Việt, không thêm key dịch, vì màn này không ở lại.
 */
@Component({
  selector: 'app-editor-demo-page',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    EditorLayoutComponent,
    RichTextEditorComponent,
    FieldErrorComponent,
  ],
  template: `
    <app-editor-layout>
      <span class="editor-topbar__status" editorStatus>Màn thử A4</span>
      <button
        type="submit"
        form="editorDemoForm"
        class="btn btn-primary btn-sm"
        editorActions
        [disabled]="postEditor.uploading()"
      >
        {{ 'common.save' | translate }}
      </button>

      <h1 class="visually-hidden">Màn thử rich text editor</h1>

      <div class="alert-inline alert-inline--success mb-4" role="note">
        <i class="bi bi-info-circle" aria-hidden="true"></i>
        <div>
          Màn tạm để review việc A4, xóa trước khi merge. Ô "bài viết" bắt buộc
          nhập; ô "trang tĩnh" không bắt buộc, dùng placeholder của trang tĩnh.
        </div>
      </div>

      <form
        id="editorDemoForm"
        #formEl
        [formGroup]="form"
        novalidate
        (ngSubmit)="submit(formEl)"
      >
        <div class="d-flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm"
            (click)="fillSample()"
          >
            Nạp nội dung mẫu
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm"
            (click)="clear()"
          >
            Xóa nội dung
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm"
            (click)="toggleDisabled()"
          >
            {{ disabled() ? 'Mở khóa' : 'Khóa' }} form
          </button>
        </div>

        <h2 class="h6 text-meta">Bài viết (bắt buộc)</h2>
        <app-rich-text-editor
          #postEditor
          formControlName="content"
          describedBy="demoContentError"
        />
        <app-field-error
          id="demoContentError"
          [control]="form.controls.content"
          [messages]="{ required: 'validation.content_required' }"
        />

        @if (saved()) {
          <div class="alert-inline alert-inline--success mt-3" role="status">
            <i class="bi bi-check-circle" aria-hidden="true"></i>
            <div>Form hợp lệ, giá trị đã gửi được (không gọi API).</div>
          </div>
        }

        <h2 class="h6 text-meta mt-5">Giá trị form (HTML gửi lên backend)</h2>
        <pre class="small border rounded p-3"><code>{{ content() }}</code></pre>

        <h2 class="h6 text-meta mt-4">
          Hiển thị như trang chi tiết bài ([innerHTML] trong .prose)
        </h2>
        <div class="prose border rounded p-3" [innerHTML]="content()"></div>

        <h2 class="h6 text-meta mt-5">Trang tĩnh (không bắt buộc)</h2>
        <app-rich-text-editor
          formControlName="page"
          placeholder="admin.page_edit.content_placeholder"
        />
        <pre
          class="small border rounded p-3 mt-3"
        ><code>{{ page() }}</code></pre>
      </form>
    </app-editor-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditorDemoPageComponent {
  protected readonly form = inject(FormBuilder).nonNullable.group({
    content: ['', [AppValidators.required]],
    page: [''],
  });
  protected readonly content = toSignal(
    this.form.controls.content.valueChanges,
    { initialValue: '' },
  );
  protected readonly page = toSignal(this.form.controls.page.valueChanges, {
    initialValue: '',
  });
  protected readonly disabled = signal(false);
  protected readonly saved = signal(false);

  protected fillSample(): void {
    this.form.controls.content.setValue(SAMPLE);
  }

  protected clear(): void {
    this.form.controls.content.setValue('');
  }

  protected toggleDisabled(): void {
    this.disabled.update((disabled) => !disabled);
    if (this.disabled()) this.form.disable();
    else this.form.enable();
  }

  protected submit(formElement: HTMLFormElement): void {
    this.saved.set(revealErrors(this.form, formElement));
  }
}
