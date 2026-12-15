import {
  AbstractControl,
  FormControl,
  FormGroup,
  FormRecord,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import {
  ApiError,
  ApiErrorCode,
  FieldError,
  isApiError,
} from '../../../core/api';
import { AppValidators } from '../../../shared/forms';
import { PostStatus } from '../posts/admin-posts.models';
import {
  AdminPostDetail,
  AdminPostTranslation,
  CreatePostBody,
  CreateTranslationBody,
  TranslationFields,
  UpdatePostBody,
  UpdateTranslationBody,
} from './post-form.models';

/**
 * Form của màn soạn bài (UC13, việc A5): dựng form, kiểm tra giống DTO backend, đổi giá trị form
 * thành body gửi API. Hàm thuần, không gọi API, không cần TestBed.
 *
 * Ràng buộc theo `TranslationFieldsDto`, `CreatePostDto` (backend/src/modules/posts/dto/):
 * tiêu đề 5-255 ký tự sau trim, nội dung bắt buộc, danh mục bắt buộc. Tóm tắt tối đa 500 ký tự
 * chặn bằng thuộc tính `maxlength` của ô (như phase 2), không có câu lỗi riêng.
 */

export const TITLE_MIN = 5;
export const TITLE_MAX = 255;
export const EXCERPT_MAX = 500;

/** Câu lỗi cho `app-field-error`, theo `invalid-feedback` của `html/admin/post-create.html` */
export const POST_FORM_MESSAGES = {
  // Phase 2 chỉ có một câu cho tiêu đề, dùng cho cả ô trống
  title: {
    required: 'validation.post_title_length',
    length: 'validation.post_title_length',
  },
  content: { required: 'validation.content_required' },
  category: { required: 'validation.category_required' },
} as const;

export interface TranslationValue {
  title: string;
  excerpt: string;
  /** HTML từ `rich-text-editor`, `''` khi trống */
  content: string;
  status: PostStatus;
}

export type TranslationForm = FormGroup<{
  title: FormControl<string>;
  excerpt: FormControl<string>;
  content: FormControl<string>;
  status: FormControl<PostStatus>;
}>;

export interface TranslationFormOptions {
  /**
   * Bản dịch không bắt buộc (tab bản dịch ở màn tạo bài, docs mục 4.3 "Đã chốt khi làm A5"):
   * trống cả tiêu đề, tóm tắt, nội dung thì hợp lệ và không lưu; đã nhập một phần thì kiểm tra như bản gốc.
   */
  optional?: boolean;
}

/** Trống cả tiêu đề, tóm tắt và nội dung (trạng thái không tính) */
export function isBlankTranslation(
  value: Pick<TranslationValue, 'title' | 'excerpt' | 'content'>,
): boolean {
  return !value.title.trim() && !value.excerpt.trim() && !value.content.trim();
}

/** Chỉ chạy `validators` khi nhóm bản dịch không trống hết (bản dịch không bắt buộc) */
function whenFilled(...validators: ValidatorFn[]): ValidatorFn {
  const combined = Validators.compose(validators) ?? (() => null);
  return (control: AbstractControl) => {
    const group = control.parent as TranslationForm | null;
    if (group && isBlankTranslation(group.getRawValue())) return null;
    return combined(control);
  };
}

/**
 * Nhóm ô của một bản dịch (bản gốc hoặc bản dịch). `initial` để điền sẵn (màn sửa bài, "Thêm bản dịch").
 *
 * @example
 * translationGroup();                                   // bản gốc ở màn tạo bài
 * translationGroup({}, { optional: true });             // tab bản dịch ở màn tạo bài
 * translationGroup(fromTranslation(post.translations[0])); // tab đã có ở màn sửa bài
 */
export function translationGroup(
  initial: Partial<TranslationValue> = {},
  options: TranslationFormOptions = {},
): TranslationForm {
  const wrap = (...validators: ValidatorFn[]): ValidatorFn =>
    options.optional
      ? whenFilled(...validators)
      : (Validators.compose(validators) ?? (() => null));

  const group: TranslationForm = new FormGroup({
    title: new FormControl(initial.title ?? '', {
      nonNullable: true,
      validators: wrap(
        AppValidators.required,
        AppValidators.length(TITLE_MIN, TITLE_MAX),
      ),
    }),
    excerpt: new FormControl(initial.excerpt ?? '', { nonNullable: true }),
    content: new FormControl(initial.content ?? '', {
      nonNullable: true,
      validators: wrap(AppValidators.required),
    }),
    status: new FormControl<PostStatus>(initial.status ?? 'draft', {
      nonNullable: true,
    }),
  });

  if (options.optional) {
    // Lỗi của một ô phụ thuộc các ô còn lại: nhập vào một ô thì kiểm tra lại cả nhóm.
    // Subscription sống cùng form, không giữ tham chiếu ra ngoài nên không cần hủy.
    let syncing = false;
    const revalidate = () => {
      if (syncing) return;
      syncing = true;
      for (const control of Object.values(group.controls)) {
        control.updateValueAndValidity({ onlySelf: true });
      }
      group.updateValueAndValidity();
      syncing = false;
    };
    revalidate();
    group.valueChanges.subscribe(revalidate);
  }
  return group;
}

/** Giá trị form của một bản dịch đã lưu (`excerpt: null` thành `''`) */
export function fromTranslation(
  translation: AdminPostTranslation,
): TranslationValue {
  return {
    title: translation.title,
    excerpt: translation.excerpt ?? '',
    content: translation.content,
    status: translation.status,
  };
}

/** Body các trường theo ngôn ngữ: trim tiêu đề, bỏ tóm tắt trống */
export function toTranslationFields(
  value: TranslationValue,
): TranslationFields {
  const excerpt = value.excerpt.trim();
  return {
    title: value.title.trim(),
    ...(excerpt ? { excerpt } : {}),
    content: value.content,
    status: value.status,
  };
}

// ---------------------------------------------------------------------------
// Màn tạo bài
// ---------------------------------------------------------------------------

export type CreatePostForm = FormGroup<{
  /** Ngôn ngữ gốc */
  languageCode: FormControl<string>;
  categoryId: FormControl<number | null>;
  /** Đường dẫn từ `POST /uploads/images`, `null` khi chưa chọn ảnh */
  thumbnail: FormControl<string | null>;
  /** Ô "Bản dịch": mã các ngôn ngữ sẽ dịch, mỗi mã có một tab và một nhóm trong `translations` */
  translationCodes: FormControl<string[]>;
  /** Bản gốc, ở ngôn ngữ `languageCode` */
  original: TranslationForm;
  /** Tab bản dịch theo mã ngôn ngữ, đều `optional` */
  translations: FormRecord<TranslationForm>;
}>;

export type CreatePostValue = ReturnType<CreatePostForm['getRawValue']>;

export function createPostForm(languageCode: string): CreatePostForm {
  return new FormGroup({
    languageCode: new FormControl(languageCode, {
      nonNullable: true,
      validators: AppValidators.required,
    }),
    categoryId: new FormControl<number | null>(null, AppValidators.required),
    thumbnail: new FormControl<string | null>(null),
    translationCodes: new FormControl<string[]>([], { nonNullable: true }),
    original: translationGroup(),
    translations: new FormRecord<TranslationForm>({}),
  });
}

/**
 * `field` lỗi của `POST /admin/posts` → đường dẫn control, cho `setServerErrors(form, err, { path })`.
 * Lỗi bản gốc backend ghi `translation.<tên>`, form đặt ở `original.<tên>`.
 */
export function createPostErrorPath(field: string): string {
  return field.startsWith('translation.')
    ? `original.${field.slice('translation.'.length)}`
    : field;
}

/** Body `POST /admin/posts`: bài + bản gốc. Gọi khi form hợp lệ (`categoryId` đã có) */
export function toCreatePostBody(value: CreatePostValue): CreatePostBody {
  return {
    languageCode: value.languageCode,
    categoryId: value.categoryId as number,
    ...(value.thumbnail ? { thumbnail: value.thumbnail } : {}),
    translation: toTranslationFields(value.original),
  };
}

/**
 * Bản dịch cần lưu sau khi tạo bài (`POST /admin/posts/:id/translations`), theo thứ tự ở ô "Bản dịch".
 * Bỏ mã không có tab, trùng ngôn ngữ gốc, và tab trống hết.
 */
export function translationsToCreate(
  value: CreatePostValue,
): CreateTranslationBody[] {
  return value.translationCodes
    .filter((code) => code !== value.languageCode)
    .flatMap((code) => {
      const translation = value.translations[code];
      if (!translation || isBlankTranslation(translation)) return [];
      return [{ languageCode: code, ...toTranslationFields(translation) }];
    });
}

/** Một bản dịch chưa lưu được sau khi tạo bài (`POST /admin/posts/:id/translations` lỗi) */
export interface FailedTranslation {
  languageCode: string;
  /** Nội dung đã nhập, để màn sửa bài điền lại vào tab "Bản dịch mới" */
  value: TranslationValue;
  /** Mã lỗi của API; lỗi mạng: `NETWORK_ERROR` */
  code: ApiErrorCode;
  /** Lỗi theo field (400), gắn lại vào ô ở màn sửa bài */
  errors: FieldError[];
}

/**
 * Router state khi màn tạo bài chuyển sang `/admin/posts/:id/edit` (docs/phase-4-frontend.md mục 4.3
 * "Đã chốt khi làm A5"): bản dịch lỗi mang theo nội dung để không mất bài người dùng vừa viết.
 */
export interface PostEditNavigationState {
  failedTranslations?: FailedTranslation[];
}

// ---------------------------------------------------------------------------
// Màn sửa bài
// ---------------------------------------------------------------------------

export type EditPostForm = FormGroup<{
  categoryId: FormControl<number | null>;
  thumbnail: FormControl<string | null>;
  /** Tab đã có bản dịch hoặc vừa bấm "Thêm bản dịch", theo mã ngôn ngữ; đều bắt buộc */
  translations: FormRecord<TranslationForm>;
}>;

/** Form màn sửa bài, điền từ `GET /admin/posts/:id` */
export function editPostForm(post: AdminPostDetail): EditPostForm {
  const translations = new FormRecord<TranslationForm>({});
  for (const translation of post.translations) {
    translations.addControl(
      translation.code,
      translationGroup(fromTranslation(translation)),
    );
  }
  return new FormGroup({
    categoryId: new FormControl<number | null>(
      post.category.id,
      AppValidators.required,
    ),
    thumbnail: new FormControl<string | null>(post.thumbnail),
    translations,
  });
}

/**
 * Body `PATCH /admin/posts/:id`: chỉ trường đã đổi so với bài đã lưu, `null` khi không có gì để lưu.
 * Bỏ ảnh gửi `thumbnail: null`.
 */
export function changedPostFields(
  value: { categoryId: number | null; thumbnail: string | null },
  saved: AdminPostDetail,
): UpdatePostBody | null {
  const body: UpdatePostBody = {};
  if (value.categoryId !== null && value.categoryId !== saved.category.id) {
    body.categoryId = value.categoryId;
  }
  if (value.thumbnail !== saved.thumbnail) body.thumbnail = value.thumbnail;
  return Object.keys(body).length ? body : null;
}

/**
 * Bản đã lưu tính theo giá trị form lúc gửi: so với bản này thay cho response, vì HTML backend lọc lại có thể
 * khác HTML của editor (không thì lần lưu sau gửi lại nội dung chưa sửa và màn luôn báo còn thay đổi).
 */
export function savedFields(
  value: TranslationValue,
): Pick<AdminPostTranslation, 'title' | 'excerpt' | 'content' | 'status'> {
  const excerpt = value.excerpt.trim();
  return {
    title: value.title.trim(),
    excerpt: excerpt || null,
    content: value.content,
    status: value.status,
  };
}

/**
 * Body `PATCH /admin/posts/:id/translations/:code`: chỉ trường đã đổi, `null` khi không có gì để lưu.
 * So sánh sau trim như backend; xóa hết tóm tắt gửi `excerpt: ''` (backend bỏ tóm tắt).
 */
export function changedTranslationFields(
  value: TranslationValue,
  saved: Pick<AdminPostTranslation, 'title' | 'excerpt' | 'content' | 'status'>,
): UpdateTranslationBody | null {
  const body: UpdateTranslationBody = {};
  const title = value.title.trim();
  const excerpt = value.excerpt.trim();
  if (title !== saved.title) body.title = title;
  if (excerpt !== (saved.excerpt ?? '')) body.excerpt = excerpt;
  if (value.content !== saved.content) body.content = value.content;
  if (value.status !== saved.status) body.status = value.status;
  return Object.keys(body).length ? body : null;
}

/** Lỗi lạ (không qua errorInterceptor) coi như lỗi mạng */
export function toApiError(err: unknown): ApiError {
  return isApiError(err)
    ? err
    : { status: 0, code: 'NETWORK_ERROR', message: '', errors: [] };
}
