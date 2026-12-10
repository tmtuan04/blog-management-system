import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import {
  NgbNav,
  NgbNavContent,
  NgbNavItem,
  NgbNavLinkBase,
  NgbNavLinkButton,
  NgbNavOutlet,
} from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { pairwise, startWith, switchMap } from 'rxjs';
import { LanguageService } from '../../../core/i18n/language.service';
import { EditorLayoutComponent } from '../../../layouts/editor-layout/editor-layout.component';
import {
  MultiSelectComponent,
  MultiSelectOption,
} from '../../../shared/components/multi-select/multi-select.component';
import { ThumbUploadComponent } from '../../../shared/components/thumb-upload/thumb-upload.component';
import { FieldErrorComponent, InvalidDirective } from '../../../shared/forms';
import { CategoryOption } from '../posts/admin-posts.models';
import { AdminPostsService } from '../posts/admin-posts.service';
import {
  POST_FORM_MESSAGES,
  TranslationForm,
  createPostForm,
  translationGroup,
} from './post-form.form';
import { PostTranslationFormComponent } from './post-translation-form.component';

/** Id tab của bản gốc: tab gốc giữ nguyên khi đổi ngôn ngữ gốc, chỉ đổi nhãn */
export const ORIGINAL_TAB = 'original';

/** Một tab ngôn ngữ: tab bản gốc (`id` = ORIGINAL_TAB) hoặc tab bản dịch (`id` = mã ngôn ngữ) */
export interface LanguageTab {
  id: string;
  code: string;
}

/**
 * Viết bài mới `/admin/posts/new` (UC13, việc A5; docs/phase-4-frontend.md mục 4.3).
 * Chuyển từ `html/admin/post-create.html`. Route khai báo trong app.routes.ts (ngoài admin-layout,
 * `roleGuard` blog_owner); màn tự bọc nội dung trong `<app-editor-layout>`.
 *
 * Phần dùng chung (ngôn ngữ gốc, ô "Bản dịch", danh mục, thumbnail) ở trên, tab ngôn ngữ ở dưới:
 * tab bản gốc luôn có, mỗi ngôn ngữ chọn ở ô "Bản dịch" thêm một tab (không bắt buộc nhập).
 *
 * - Ngôn ngữ gốc mặc định: ngôn ngữ đang chọn nếu đang hoạt động, không thì ngôn ngữ mặc định (docs mục 4.3).
 * - Đổi ngôn ngữ gốc: nội dung tab gốc giữ nguyên, chỉ đổi nhãn; ngôn ngữ mới bị bỏ khỏi ô "Bản dịch".
 *   Khác phase 2 (nội dung đi theo ngôn ngữ): thường đổi ngôn ngữ gốc là để sửa lựa chọn sai sau khi đã viết.
 * - Chọn một ngôn ngữ ở ô "Bản dịch" thì mở tab của nó ("Chọn tất cả" giữ tab đang mở). Bỏ chọn thì ẩn tab,
 *   nội dung đã nhập giữ lại để chọn lại vẫn còn; đang mở tab đó thì về tab gốc.
 */
@Component({
  selector: 'app-post-create-page',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NgbNav,
    NgbNavItem,
    NgbNavLinkBase,
    NgbNavLinkButton,
    NgbNavContent,
    NgbNavOutlet,
    EditorLayoutComponent,
    MultiSelectComponent,
    ThumbUploadComponent,
    FieldErrorComponent,
    InvalidDirective,
    PostTranslationFormComponent,
  ],
  templateUrl: './post-create-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCreatePageComponent {
  private readonly language = inject(LanguageService);
  private readonly postsService = inject(AdminPostsService);

  protected readonly originalTab = ORIGINAL_TAB;
  protected readonly messages = POST_FORM_MESSAGES;
  protected readonly languages = this.language.languages;

  readonly form = createPostForm(this.initialLanguage());

  /** Ngôn ngữ gốc đang chọn */
  protected readonly originalCode = toSignal(
    this.form.controls.languageCode.valueChanges,
    { initialValue: this.form.controls.languageCode.value },
  );
  private readonly translationCodes = toSignal(
    this.form.controls.translationCodes.valueChanges,
    { initialValue: this.form.controls.translationCodes.value },
  );

  /** Lựa chọn của ô "Bản dịch": ngôn ngữ đang hoạt động trừ ngôn ngữ gốc */
  protected readonly translationOptions = computed<MultiSelectOption[]>(() =>
    this.languages()
      .filter((lang) => lang.code !== this.originalCode())
      .map((lang) => ({ value: lang.code, label: lang.name })),
  );

  protected readonly tabs = computed<LanguageTab[]>(() => [
    { id: ORIGINAL_TAB, code: this.originalCode() },
    ...this.translationCodes().map((code) => ({ id: code, code })),
  ]);
  protected readonly activeTab = signal<string>(ORIGINAL_TAB);

  /** Danh mục, tên theo ngôn ngữ đang chọn: tải lại khi đổi ngôn ngữ */
  protected readonly categories = toSignal(
    toObservable(this.language.current).pipe(
      switchMap(() => this.postsService.categories()),
    ),
    { initialValue: [] as CategoryOption[] },
  );

  /** Nhóm ô của tab bản dịch đã bỏ chọn: chọn lại thì nội dung vẫn còn */
  private readonly removedTranslations = new Map<string, TranslationForm>();

  constructor() {
    // Ngôn ngữ gốc mới không còn là bản dịch
    this.form.controls.languageCode.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((code) => {
        const codes = this.form.controls.translationCodes;
        if (codes.value.includes(code)) {
          codes.setValue(codes.value.filter((c) => c !== code));
        }
      });

    // Ô "Bản dịch" đổi: thêm / bỏ nhóm ô của từng tab
    this.form.controls.translationCodes.valueChanges
      .pipe(
        startWith(this.form.controls.translationCodes.value),
        pairwise(),
        takeUntilDestroyed(),
      )
      .subscribe(([previous, next]) => this.syncTranslations(previous, next));
  }

  protected languageName(code: string): string {
    return this.languages().find((lang) => lang.code === code)?.name ?? code;
  }

  protected groupOf(tab: LanguageTab): TranslationForm {
    if (tab.id === ORIGINAL_TAB) return this.form.controls.original;
    // Tab vừa bỏ chọn: ngbNavOutlet còn kiểm tra pane của nó một lần trước khi hủy, nhóm ô đã cất vào removedTranslations
    return (this.form.controls.translations.controls[tab.code] ??
      this.removedTranslations.get(tab.code))!;
  }

  private syncTranslations(previous: string[], next: string[]): void {
    const record = this.form.controls.translations;
    const removed = previous.filter((code) => !next.includes(code));
    const added = next.filter((code) => !previous.includes(code));

    for (const code of removed) {
      const group = record.controls[code];
      if (group) this.removedTranslations.set(code, group);
      record.removeControl(code);
    }
    for (const code of added) {
      record.addControl(
        code,
        this.removedTranslations.get(code) ??
          translationGroup({}, { optional: true }),
      );
      this.removedTranslations.delete(code);
    }

    if (removed.includes(this.activeTab())) this.activeTab.set(ORIGINAL_TAB);
    // Chọn đúng một ngôn ngữ: mở tab của nó để soạn. "Chọn tất cả" (nhiều ngôn ngữ một lúc) giữ tab đang mở
    if (added.length === 1) this.activeTab.set(added[0]);
  }

  private initialLanguage(): string {
    const languages = this.language.languages();
    const current = this.language.current();
    if (languages.some((lang) => lang.code === current)) return current;
    return this.language.defaultLanguage()?.code ?? languages[0]?.code ?? '';
  }
}
