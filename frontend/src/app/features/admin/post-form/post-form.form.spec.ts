import { ApiError } from '../../../core/api';
import { setServerErrors } from '../../../shared/forms';
import {
  changedPostFields,
  changedTranslationFields,
  createPostErrorPath,
  createPostForm,
  editPostForm,
  isBlankTranslation,
  toCreatePostBody,
  translationGroup,
  translationsToCreate,
} from './post-form.form';
import { AdminPostDetail, AdminPostTranslation } from './post-form.models';

const original: AdminPostTranslation = {
  code: 'vi',
  isOriginal: true,
  title: 'Ghi chép Hà Giang',
  slug: 'ghi-chep-ha-giang',
  excerpt: null,
  content: '<p>Nội dung</p>',
  status: 'published',
  viewCount: 12,
  publishedAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const post: AdminPostDetail = {
  id: 10,
  languageCode: 'vi',
  category: { id: 3, name: 'Du lịch' },
  thumbnail: 'uploads/images/a.webp',
  translations: [
    original,
    {
      ...original,
      code: 'en',
      isOriginal: false,
      title: 'Ha Giang notes',
      slug: 'ha-giang-notes',
      excerpt: 'Short',
      status: 'draft',
    },
  ],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const filled = {
  title: 'Ghi chép Hà Giang',
  excerpt: '',
  content: '<p>Nội dung</p>',
};

describe('post-form.form', () => {
  describe('translationGroup (bắt buộc)', () => {
    it('trống: lỗi required ở tiêu đề và nội dung', () => {
      const group = translationGroup();
      expect(group.controls.title.errors).toEqual({ required: true });
      expect(group.controls.content.errors).toEqual({ required: true });
      expect(group.controls.status.value).toBe('draft');
    });

    it('tiêu đề 5-255 ký tự sau trim', () => {
      const group = translationGroup({ content: '<p>x</p>' });
      group.controls.title.setValue('  Ngắn gọn ');
      expect(group.controls.title.valid).toBe(true);
      // 4 ký tự sau trim
      group.controls.title.setValue('  Ngắn ');
      expect(group.controls.title.hasError('length')).toBe(true);
      group.controls.title.setValue(' Abc ');
      expect(group.controls.title.errors).toEqual({
        length: { min: 5, max: 255 },
      });
      group.controls.title.setValue('a'.repeat(256));
      expect(group.controls.title.hasError('length')).toBe(true);
    });

    it('nội dung chỉ có khoảng trắng tính là trống', () => {
      const group = translationGroup({ title: 'Tiêu đề đủ dài' });
      group.controls.content.setValue('   ');
      expect(group.controls.content.errors).toEqual({ required: true });
    });
  });

  describe('translationGroup (optional, tab bản dịch ở màn tạo bài)', () => {
    it('trống hết thì hợp lệ', () => {
      const group = translationGroup({}, { optional: true });
      expect(group.valid).toBe(true);
    });

    it('nhập tiêu đề thì nội dung thành bắt buộc, xóa tiêu đề thì hết lỗi', () => {
      const group = translationGroup({}, { optional: true });
      group.controls.title.setValue('Ha Giang notes');
      expect(group.controls.content.errors).toEqual({ required: true });
      expect(group.invalid).toBe(true);

      group.controls.title.setValue('');
      expect(group.controls.content.errors).toBeNull();
      expect(group.valid).toBe(true);
    });

    it('chỉ nhập tóm tắt cũng tính là đã nhập', () => {
      const group = translationGroup({}, { optional: true });
      group.controls.excerpt.setValue('Tóm tắt');
      expect(group.controls.title.errors).toEqual({ required: true });
      expect(group.controls.content.errors).toEqual({ required: true });
    });

    it('trạng thái lỗi của ô khác phát sự kiện để field-error cập nhật', () => {
      const group = translationGroup({}, { optional: true });
      const statuses: string[] = [];
      group.controls.content.statusChanges.subscribe((s) => statuses.push(s));
      group.controls.title.setValue('Ha Giang notes');
      expect(statuses).toContain('INVALID');
    });

    it('nhóm optional trong form: form hợp lệ khi tab bản dịch trống', () => {
      const form = createPostForm('vi');
      form.patchValue({ categoryId: 3, original: filled });
      form.controls.translations.addControl(
        'en',
        translationGroup({}, { optional: true }),
      );
      expect(form.valid).toBe(true);

      form.controls.translations.controls['en'].controls.title.setValue(
        'Ha Giang notes',
      );
      expect(form.invalid).toBe(true);
    });
  });

  it('isBlankTranslation: bỏ qua khoảng trắng, không tính trạng thái', () => {
    expect(isBlankTranslation({ title: ' ', excerpt: '', content: '' })).toBe(
      true,
    );
    expect(
      isBlankTranslation({ title: '', excerpt: '', content: '<p>x</p>' }),
    ).toBe(false);
  });

  describe('màn tạo bài', () => {
    it('createPostForm: ngôn ngữ gốc điền sẵn, danh mục bắt buộc', () => {
      const form = createPostForm('en');
      expect(form.controls.languageCode.value).toBe('en');
      expect(form.controls.categoryId.errors).toEqual({ required: true });
      expect(form.controls.thumbnail.value).toBeNull();
    });

    it('toCreatePostBody: trim tiêu đề, bỏ tóm tắt và thumbnail trống', () => {
      const form = createPostForm('vi');
      form.patchValue({
        categoryId: 3,
        original: { ...filled, title: '  Ghi chép Hà Giang ', excerpt: '  ' },
      });
      expect(toCreatePostBody(form.getRawValue())).toEqual({
        languageCode: 'vi',
        categoryId: 3,
        translation: {
          title: 'Ghi chép Hà Giang',
          content: '<p>Nội dung</p>',
          status: 'draft',
        },
      });
    });

    it('toCreatePostBody: có thumbnail và tóm tắt thì gửi', () => {
      const form = createPostForm('vi');
      form.patchValue({
        categoryId: 3,
        thumbnail: 'uploads/images/a.webp',
        original: { ...filled, excerpt: 'Tóm tắt' },
      });
      const body = toCreatePostBody(form.getRawValue());
      expect(body.thumbnail).toBe('uploads/images/a.webp');
      expect(body.translation.excerpt).toBe('Tóm tắt');
    });

    it('translationsToCreate: theo thứ tự ô "Bản dịch", bỏ tab trống, bỏ ngôn ngữ gốc', () => {
      const form = createPostForm('vi');
      for (const code of ['en', 'fr', 'ja', 'vi']) {
        form.controls.translations.addControl(
          code,
          translationGroup({}, { optional: true }),
        );
      }
      form.patchValue({
        translationCodes: ['ja', 'fr', 'en', 'vi'],
        translations: {
          en: { title: 'Ha Giang notes', content: '<p>EN</p>' },
          ja: {
            title: 'ハザン旅行記',
            content: '<p>JA</p>',
            status: 'published',
          },
          vi: { title: 'Không lưu', content: '<p>VI</p>' },
        },
      });

      expect(translationsToCreate(form.getRawValue())).toEqual([
        {
          languageCode: 'ja',
          title: 'ハザン旅行記',
          content: '<p>JA</p>',
          status: 'published',
        },
        {
          languageCode: 'en',
          title: 'Ha Giang notes',
          content: '<p>EN</p>',
          status: 'draft',
        },
      ]);
    });

    it('createPostErrorPath + setServerErrors: lỗi translation.* gắn vào bản gốc, lỗi chung để màn báo', () => {
      const form = createPostForm('vi');
      const err: ApiError = {
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu không hợp lệ',
        errors: [
          {
            field: 'translation.title',
            message: 'Tiêu đề cần từ 5 đến 255 ký tự.',
          },
          { field: 'categoryId', message: 'Chọn danh mục cho bài viết.' },
          {
            field: 'translation',
            message: 'Thiếu nội dung bản gốc của bài viết.',
          },
        ],
      };

      const { matched, unmatched } = setServerErrors(form, err, {
        path: createPostErrorPath,
      });

      expect(matched).toEqual(['original.title', 'categoryId']);
      expect(unmatched.map((e) => e.field)).toEqual(['translation']);
      expect(form.controls.original.controls.title.errors?.['server']).toEqual({
        message: 'Tiêu đề cần từ 5 đến 255 ký tự.',
      });
    });
  });

  describe('màn sửa bài', () => {
    it('editPostForm: điền phần dùng chung và mọi bản dịch, excerpt null thành rỗng', () => {
      const form = editPostForm(post);
      expect(form.controls.categoryId.value).toBe(3);
      expect(form.controls.thumbnail.value).toBe('uploads/images/a.webp');
      expect(Object.keys(form.controls.translations.controls)).toEqual([
        'vi',
        'en',
      ]);
      expect(form.controls.translations.controls['vi'].getRawValue()).toEqual({
        title: 'Ghi chép Hà Giang',
        excerpt: '',
        content: '<p>Nội dung</p>',
        status: 'published',
      });
      expect(form.valid).toBe(true);
    });

    it('changedPostFields: null khi không đổi, bỏ ảnh gửi thumbnail null', () => {
      expect(
        changedPostFields({ categoryId: 3, thumbnail: post.thumbnail }, post),
      ).toBeNull();
      expect(
        changedPostFields({ categoryId: 4, thumbnail: null }, post),
      ).toEqual({ categoryId: 4, thumbnail: null });
    });

    it('changedTranslationFields: chỉ trường đã đổi, so sánh sau trim', () => {
      const saved = post.translations[1];
      expect(
        changedTranslationFields(
          {
            title: ' Ha Giang notes ',
            excerpt: 'Short',
            content: saved.content,
            status: 'draft',
          },
          saved,
        ),
      ).toBeNull();
      expect(
        changedTranslationFields(
          {
            title: 'Ha Giang travel notes',
            excerpt: '',
            content: saved.content,
            status: 'published',
          },
          saved,
        ),
      ).toEqual({
        title: 'Ha Giang travel notes',
        excerpt: '',
        status: 'published',
      });
    });

    it('changedTranslationFields: tóm tắt null và ô trống là như nhau', () => {
      const saved = post.translations[0];
      expect(
        changedTranslationFields(
          {
            title: saved.title,
            excerpt: '',
            content: '<p>Mới</p>',
            status: saved.status,
          },
          saved,
        ),
      ).toEqual({ content: '<p>Mới</p>' });
    });
  });
});
