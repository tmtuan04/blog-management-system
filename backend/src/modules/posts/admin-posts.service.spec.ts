import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AppException } from '../../common/errors';
import { CachePrefix } from '../../common/utils/redis-keys';
import type { AuthUser } from '../../common/types/request-context';
import { CacheService } from '../../infra/redis/cache.service';
import { UploadService } from '../../infra/upload/upload.service';
import { Category } from '../categories/models/category.model';
import { Language } from '../languages/models/language.model';
import { AdminPostsService } from './admin-posts.service';
import { CreatePostDto } from './dto/create-post.dto';
import { CATEGORY_MESSAGE, THUMBNAIL_MESSAGE } from './dto/post-fields';
import { PostTranslation } from './models/post-translation.model';
import { Post } from './models/post.model';

describe('AdminPostsService', () => {
  let service: AdminPostsService;
  const owner: AuthUser = { id: 1, role: 'blog_owner', jti: 'a' };
  const admin: AuthUser = { id: 9, role: 'super_admin', jti: 'b' };

  const postModel = {
    findAndCountAll: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
    create: jest.fn(),
  };
  const translationModel = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };
  const languageModel = { findOne: jest.fn() };
  const categoryModel = { findByPk: jest.fn() };
  const sequelize = {
    escape: jest.fn((value: unknown) =>
      typeof value === 'string' ? `'${value}'` : String(value),
    ),
    transaction: jest.fn(
      async <T>(callback: (t: unknown) => Promise<T>): Promise<T> =>
        callback({}),
    ),
  };
  const cache = { invalidate: jest.fn().mockResolvedValue(undefined) };
  const upload = {
    exists: jest.fn().mockResolvedValue(true),
    remove: jest.fn().mockResolvedValue(undefined),
  };

  const now = new Date('2026-11-01T10:00:00.000Z');
  const later = new Date('2026-11-02T10:00:00.000Z');

  const ownedPost = (overrides: Record<string, unknown> = {}) => {
    const vi = {
      languageId: 1,
      title: 'Bai viet tieng Viet',
      slug: 'bai-viet-tieng-viet',
      excerpt: 'Tom tat',
      content: '<p>Noi dung</p>',
      status: 'published' as const,
      viewCount: 3,
      publishedAt: now,
      updatedAt: later,
      language: { id: 1, code: 'vi' },
    };
    const en = {
      languageId: 2,
      title: 'English post',
      slug: 'english-post',
      excerpt: null,
      content: '<p>Content</p>',
      status: 'draft' as const,
      viewCount: 0,
      publishedAt: null,
      updatedAt: now,
      language: { id: 2, code: 'en' },
    };
    return {
      id: 10,
      userId: 1,
      languageId: 1,
      categoryId: 5,
      thumbnail: 'uploads/images/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
      createdAt: now,
      updatedAt: now,
      language: { id: 1, code: 'vi' },
      author: { id: 1, fullName: 'Nguyễn Văn An' },
      translations: [en, vi],
      category: {
        translations: [
          { name: 'Du lịch', language: { id: 1, isDefault: true } },
          { name: 'Travel', language: { id: 2, isDefault: false } },
        ],
      },
      save: jest.fn().mockResolvedValue(undefined),
      destroy: jest.fn().mockResolvedValue(undefined),
      ...overrides,
    };
  };

  const createDto = (
    overrides: Partial<CreatePostDto> = {},
  ): CreatePostDto => ({
    languageCode: 'vi',
    categoryId: 5,
    translation: {
      title: 'Bai viet moi day',
      excerpt: 'Tom tat',
      content: '<p>Noi dung hop le</p>',
      status: 'draft',
    },
    ...overrides,
  });

  const activeLanguages: Record<string, { id: number; code: string }> = {
    vi: { id: 1, code: 'vi' },
    en: { id: 2, code: 'en' },
    ja: { id: 3, code: 'ja' },
  };
  const findActiveLanguage = ({ where }: { where: { code: string } }) =>
    Promise.resolve(activeLanguages[where.code] ?? null);

  /** Bản dịch English (không phải bản gốc) của ownedPost */
  const englishTranslation = (overrides: Record<string, unknown> = {}) => ({
    id: 20,
    postId: 10,
    languageId: 2,
    title: 'English post',
    slug: 'english-post',
    excerpt: null as string | null,
    content: '<p>Content</p>',
    status: 'draft',
    publishedAt: null as Date | null,
    save: jest.fn().mockResolvedValue(undefined),
    destroy: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  });

  const errorOf = (promise: Promise<unknown>) =>
    promise.then(
      () => {
        throw new Error('phải ném lỗi');
      },
      (error: unknown) => error as AppException,
    );

  beforeEach(async () => {
    jest.clearAllMocks();
    translationModel.findAll.mockResolvedValue([]);
    cache.invalidate.mockResolvedValue(undefined);
    upload.exists.mockResolvedValue(true);
    upload.remove.mockResolvedValue(undefined);
    sequelize.transaction.mockImplementation(
      async <T>(callback: (t: unknown) => Promise<T>): Promise<T> =>
        callback({}),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminPostsService,
        { provide: getModelToken(Post), useValue: postModel },
        { provide: getModelToken(PostTranslation), useValue: translationModel },
        { provide: getModelToken(Language), useValue: languageModel },
        { provide: getModelToken(Category), useValue: categoryModel },
        { provide: Sequelize, useValue: sequelize },
        { provide: CacheService, useValue: cache },
        { provide: UploadService, useValue: upload },
      ],
    }).compile();
    service = moduleRef.get(AdminPostsService);
  });

  describe('list', () => {
    it('trả trang rỗng khi không có bài', async () => {
      postModel.findAndCountAll.mockResolvedValue({ rows: [], count: 0 });

      const result = await service.list(owner, { page: 1, limit: 10 });

      expect(postModel.findAll).not.toHaveBeenCalled();
      expect(result.items).toEqual([]);
      expect(result.meta).toEqual({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
      });
    });

    it('giữ thứ tự id từ trang đã sort và map DTO danh sách', async () => {
      const first = ownedPost({ id: 2, updatedAt: later });
      const second = ownedPost({
        id: 1,
        updatedAt: now,
        translations: [
          {
            languageId: 1,
            title: 'Bai cu',
            slug: 'bai-cu',
            excerpt: null,
            content: '<p>x</p>',
            status: 'draft',
            viewCount: 0,
            publishedAt: null,
            updatedAt: now,
            language: { id: 1, code: 'vi' },
          },
        ],
      });
      // findAll trả ngược thứ tự để kiểm tra map lại theo ids
      postModel.findAndCountAll.mockResolvedValue({
        rows: [{ id: 2 }, { id: 1 }],
        count: 2,
      });
      postModel.findAll.mockResolvedValue([second, first]);

      const result = await service.list(owner, {
        page: 1,
        limit: 10,
        categoryId: 5,
        status: 'published',
        language: 'en',
        q: '100%',
      });

      expect(sequelize.escape).toHaveBeenCalledWith('published');
      expect(sequelize.escape).toHaveBeenCalledWith('en');
      expect(sequelize.escape).toHaveBeenCalledWith('%100\\%%');
      expect(result.items.map((item) => item.id)).toEqual([2, 1]);
      expect(result.items[0]).toMatchObject({
        id: 2,
        title: 'Bai viet tieng Viet',
        languageCode: 'vi',
        author: { id: 1, fullName: 'Nguyễn Văn An' },
        category: { id: 5, name: 'Du lịch' },
        translations: [
          { code: 'vi', status: 'published', slug: 'bai-viet-tieng-viet' },
          { code: 'en', status: 'draft', slug: 'english-post' },
        ],
      });
      expect(result.items[0].updatedAt).toEqual(later);
      expect(result.meta.total).toBe(2);
    });

    it('Super Admin: ẩn bản nháp của người khác, bản gốc là nháp thì lấy tiêu đề bản dịch', async () => {
      const [en, vi] = ownedPost().translations;
      const post = ownedPost({
        translations: [
          { ...vi, status: 'draft', updatedAt: later },
          { ...en, status: 'published', updatedAt: now },
        ],
      });
      postModel.findAndCountAll.mockResolvedValue({
        rows: [{ id: 10 }],
        count: 1,
      });
      postModel.findAll.mockResolvedValue([post]);

      const query = { page: 1, limit: 10 };
      const forAdmin = await service.list(admin, query);
      expect(forAdmin.items[0].title).toBe('English post');
      expect(forAdmin.items[0].translations).toEqual([
        { code: 'en', status: 'published', slug: 'english-post' },
      ]);
      expect(forAdmin.items[0].updatedAt).toEqual(now);

      // Chính tác giả vẫn thấy đủ
      const forOwner = await service.list(owner, query);
      expect(forOwner.items[0].translations).toHaveLength(2);
    });
  });

  describe('counts', () => {
    it('trả 0 cho mọi trạng thái khi không có bài', async () => {
      postModel.findAll.mockResolvedValue([]);

      const result = await service.counts(owner, {});

      expect(result).toEqual({ all: 0, draft: 0, published: 0, archived: 0 });
    });

    it('cộng theo trạng thái bản gốc, all là tổng, COUNT dạng chuỗi được đổi sang số', async () => {
      // MySQL trả COUNT dạng chuỗi hoặc số tùy driver
      postModel.findAll.mockResolvedValue([
        { status: 'draft', total: '3' },
        { status: 'published', total: 8 },
      ]);

      const result = await service.counts(owner, {});

      expect(result).toEqual({ all: 11, draft: 3, published: 8, archived: 0 });
    });

    it('dùng bộ lọc của danh sách: bài của mình, danh mục, ngôn ngữ, từ khóa', async () => {
      postModel.findAll.mockResolvedValue([]);

      await service.counts(owner, { categoryId: 5, language: 'en', q: '100%' });

      const options = postModel.findAll.mock.calls[0][0] as {
        where: Record<symbol, unknown[]>;
        group: string[];
      };
      const conditions = options.where[Op.and];
      expect(conditions).toEqual(
        expect.arrayContaining([{ userId: 1 }, { categoryId: 5 }]),
      );
      // userId, categoryId, EXISTS ngôn ngữ, EXISTS từ khóa; không có điều kiện status
      expect(conditions).toHaveLength(4);
      expect(options.group).toEqual(['status']);
      expect(sequelize.escape).toHaveBeenCalledWith('en');
      expect(sequelize.escape).toHaveBeenCalledWith('%100\\%%');
    });
  });

  describe('quyền của Super Admin', () => {
    it('bộ lọc: không giới hạn theo mình, có điều kiện ẩn nháp, lọc theo tác giả', async () => {
      postModel.findAll.mockResolvedValue([]);

      await service.counts(admin, { authorId: 2 });

      const options = postModel.findAll.mock.calls[0][0] as {
        where: Record<symbol, unknown[]>;
      };
      const conditions = options.where[Op.and];
      expect(conditions).toHaveLength(2);
      expect(conditions).toContainEqual({ userId: 2 });
      expect(conditions).not.toContainEqual({ userId: 9 });
      expect(JSON.stringify(conditions)).toContain("pt.status <> 'draft'");
    });

    it('authors: map id và tên tác giả', async () => {
      postModel.findAll.mockResolvedValue([ownedPost()]);
      expect(await service.authors(admin)).toEqual([
        { id: 1, fullName: 'Nguyễn Văn An' },
      ]);
    });

    it('archive: chỉ đổi bản đang đăng, xóa cache', async () => {
      postModel.findByPk.mockResolvedValue(ownedPost());
      translationModel.findOne.mockResolvedValue({ id: 20 });

      await service.archive(admin, 10);

      expect(translationModel.update).toHaveBeenCalledWith(
        { status: 'archived' },
        { where: { postId: 10, status: 'published' } },
      );
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.posts);
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.categories);
    });

    it('xóa được bài của người khác đã có bản không phải nháp', async () => {
      const post = ownedPost();
      postModel.findByPk.mockResolvedValue(post);
      translationModel.findOne.mockResolvedValue({ id: 20 });

      await service.remove(admin, 10);

      expect(post.destroy).toHaveBeenCalled();
    });

    it('403 khi gỡ, xóa bài của người khác chỉ có bản nháp; 404 khi không có bài', async () => {
      const post = ownedPost();
      postModel.findByPk.mockResolvedValue(post);
      translationModel.findOne.mockResolvedValue(null);

      for (const call of [
        () => service.archive(admin, 10),
        () => service.remove(admin, 10),
      ]) {
        expect((await errorOf(call())).getStatus()).toBe(403);
      }
      expect(post.destroy).not.toHaveBeenCalled();
      expect(translationModel.update).not.toHaveBeenCalled();

      postModel.findByPk.mockResolvedValue(null);
      expect((await errorOf(service.archive(admin, 99))).getStatus()).toBe(404);
    });

    it('vẫn 403 khi xem chi tiết, sửa bài của người khác', async () => {
      postModel.findByPk.mockResolvedValue(ownedPost());
      for (const call of [
        () => service.findOne(admin.id, 10),
        () => service.update(admin.id, 10, { categoryId: 5 }),
        () => service.updateTranslation(admin.id, 10, 'vi', { title: 'Khac' }),
      ]) {
        expect((await errorOf(call())).getStatus()).toBe(403);
      }
    });
  });

  describe('findOne', () => {
    it('404 khi không có bài', async () => {
      postModel.findByPk.mockResolvedValue(null);
      const error = await errorOf(service.findOne(1, 99));
      expect(error.getStatus()).toBe(404);
    });

    it('403 khi bài của người khác', async () => {
      postModel.findByPk.mockResolvedValue(ownedPost({ userId: 2 }));
      const error = await errorOf(service.findOne(1, 10));
      expect(error.getStatus()).toBe(403);
      expect(error.message).toBe('Bạn chỉ quản lý được bài viết của mình');
    });

    it('trả chi tiết, bản gốc đứng đầu', async () => {
      postModel.findByPk.mockResolvedValue(ownedPost());
      const detail = await service.findOne(1, 10);
      expect(detail.translations.map((t) => t.code)).toEqual(['vi', 'en']);
      expect(detail.translations[0].isOriginal).toBe(true);
      expect(detail.category.name).toBe('Du lịch');
      expect(detail.languageCode).toBe('vi');
    });
  });

  describe('create', () => {
    beforeEach(() => {
      languageModel.findOne.mockResolvedValue({
        id: 1,
        code: 'vi',
        isActive: true,
      });
      categoryModel.findByPk.mockResolvedValue({ id: 5 });
      postModel.create.mockResolvedValue({ id: 10 });
      translationModel.create.mockResolvedValue({});
      postModel.findByPk.mockResolvedValue(ownedPost());
    });

    it('ngôn ngữ không hoạt động → 400 field languageCode', async () => {
      languageModel.findOne.mockResolvedValue(null);
      const error = await errorOf(service.create(1, createDto()));
      expect(error.getStatus()).toBe(400);
      expect(error.errors).toEqual([
        {
          field: 'languageCode',
          message: 'Ngôn ngữ không tồn tại hoặc đã tắt.',
        },
      ]);
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it('danh mục không tồn tại → 400 field categoryId', async () => {
      categoryModel.findByPk.mockResolvedValue(null);
      const error = await errorOf(service.create(1, createDto()));
      expect(error.getStatus()).toBe(400);
      expect(error.errors).toEqual([
        { field: 'categoryId', message: CATEGORY_MESSAGE },
      ]);
    });

    it('thumbnail không có trên đĩa → 400 field thumbnail', async () => {
      upload.exists.mockResolvedValue(false);
      const error = await errorOf(
        service.create(
          1,
          createDto({
            thumbnail:
              'uploads/images/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
          }),
        ),
      );
      expect(error.getStatus()).toBe(400);
      expect(error.errors).toEqual([
        { field: 'thumbnail', message: THUMBNAIL_MESSAGE },
      ]);
    });

    it('nội dung rỗng sau sanitize → 400 field translation.content', async () => {
      const error = await errorOf(
        service.create(
          1,
          createDto({
            translation: {
              title: 'Bai viet moi day',
              content: '<script>alert(1)</script>',
              status: 'draft',
            },
          }),
        ),
      );
      expect(error.getStatus()).toBe(400);
      expect(error.errors).toEqual([
        { field: 'translation.content', message: 'Nhập nội dung bài viết.' },
      ]);
    });

    it('tạo bài + bản gốc trong transaction, xóa cache, trả chi tiết', async () => {
      const detail = await service.create(
        1,
        createDto({
          thumbnail: 'uploads/images/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
          translation: {
            title: 'Bai viet moi day',
            excerpt: '',
            content: '<p>Noi dung</p><script>x</script>',
            status: 'published',
          },
        }),
      );

      expect(sequelize.transaction).toHaveBeenCalled();
      expect(postModel.create).toHaveBeenCalledWith(
        {
          userId: 1,
          languageId: 1,
          categoryId: 5,
          thumbnail: 'uploads/images/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
        },
        { transaction: {} },
      );
      expect(translationModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: 10,
          languageId: 1,
          title: 'Bai viet moi day',
          slug: 'bai-viet-moi-day',
          excerpt: null,
          content: '<p>Noi dung</p>',
          status: 'published',
          publishedAt: expect.any(Date),
        }),
        { transaction: {} },
      );
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.posts);
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.categories);
      expect(detail.id).toBe(10);
    });
  });

  describe('addTranslation', () => {
    beforeEach(() => {
      languageModel.findOne.mockImplementation(findActiveLanguage);
      postModel.findByPk.mockResolvedValue(ownedPost());
      translationModel.findOne.mockResolvedValue(null);
      translationModel.create.mockResolvedValue({});
    });

    const body = {
      languageCode: 'ja',
      title: 'Japanese version',
      content: '<p>Naiyou</p>',
      status: 'draft' as const,
    };

    it('409 khi bài đã có bản dịch ở ngôn ngữ đó', async () => {
      translationModel.findOne.mockResolvedValue({ id: 20 });
      const error = await errorOf(service.addTranslation(1, 10, body));
      expect(error.getStatus()).toBe(409);
      expect(error.errors).toEqual([
        {
          field: 'languageCode',
          message: 'Bài viết đã có bản dịch ở ngôn ngữ này.',
        },
      ]);
      expect(translationModel.create).not.toHaveBeenCalled();
    });

    it('400 khi ngôn ngữ đã tắt', async () => {
      const error = await errorOf(
        service.addTranslation(1, 10, { ...body, languageCode: 'fr' }),
      );
      expect(error.getStatus()).toBe(400);
      expect(error.errors?.[0].field).toBe('languageCode');
    });

    it('403 khi bài của người khác', async () => {
      postModel.findByPk.mockResolvedValue(ownedPost({ userId: 2 }));
      const error = await errorOf(service.addTranslation(1, 10, body));
      expect(error.getStatus()).toBe(403);
    });

    it('tạo bản dịch, xóa cache', async () => {
      await service.addTranslation(1, 10, body);
      expect(translationModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: 10,
          languageId: 3,
          title: 'Japanese version',
          slug: 'japanese-version',
          publishedAt: null,
        }),
      );
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.posts);
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.categories);
    });
  });

  describe('updateTranslation', () => {
    beforeEach(() => {
      postModel.findByPk.mockResolvedValue(ownedPost());
    });

    it('404 khi bài chưa có bản dịch ở ngôn ngữ đó', async () => {
      translationModel.findOne.mockResolvedValue(null);
      const error = await errorOf(
        service.updateTranslation(1, 10, 'ja', { title: 'Tieu de moi' }),
      );
      expect(error.getStatus()).toBe(404);
    });

    it('đổi tiêu đề thì sinh lại slug, bỏ qua chính bản dịch', async () => {
      const translation = englishTranslation();
      translationModel.findOne.mockResolvedValue(translation);

      await service.updateTranslation(1, 10, 'en', {
        title: 'Updated English title',
      });

      expect(translation.title).toBe('Updated English title');
      expect(translation.slug).toBe('updated-english-title');
      const [{ where }] = translationModel.findAll.mock.calls[0] as [
        { where: Record<string, unknown> },
      ];
      expect(where).toMatchObject({ languageId: 2, id: expect.anything() });
      expect(translation.save).toHaveBeenCalled();
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.posts);
    });

    it('giữ slug khi tiêu đề không đổi, excerpt rỗng thì bỏ tóm tắt', async () => {
      const translation = englishTranslation({ excerpt: 'Tom tat cu' });
      translationModel.findOne.mockResolvedValue(translation);

      await service.updateTranslation(1, 10, 'en', {
        title: 'English post',
        excerpt: '',
      });

      expect(translationModel.findAll).not.toHaveBeenCalled();
      expect(translation.slug).toBe('english-post');
      expect(translation.excerpt).toBeNull();
    });

    it('ghi publishedAt lần đầu chuyển sang published', async () => {
      const translation = englishTranslation();
      translationModel.findOne.mockResolvedValue(translation);

      await service.updateTranslation(1, 10, 'en', { status: 'published' });

      expect(translation.status).toBe('published');
      expect(translation.publishedAt).toBeInstanceOf(Date);
    });

    it('các lần sau giữ nguyên publishedAt', async () => {
      const translation = englishTranslation({
        status: 'archived',
        publishedAt: now,
      });
      translationModel.findOne.mockResolvedValue(translation);

      await service.updateTranslation(1, 10, 'en', { status: 'published' });

      expect(translation.publishedAt).toBe(now);
    });

    it('nội dung rỗng sau sanitize → 400 field content', async () => {
      translationModel.findOne.mockResolvedValue(englishTranslation());
      const error = await errorOf(
        service.updateTranslation(1, 10, 'en', {
          content: '<script></script>',
        }),
      );
      expect(error.errors).toEqual([
        { field: 'content', message: 'Nhập nội dung bài viết.' },
      ]);
    });
  });

  describe('removeTranslation', () => {
    beforeEach(() => {
      postModel.findByPk.mockResolvedValue(ownedPost());
    });

    it('không xóa được bản gốc → 400 ORIGINAL_TRANSLATION_REQUIRED', async () => {
      const original = englishTranslation({ id: 19, languageId: 1 });
      translationModel.findOne.mockResolvedValue(original);

      const error = await errorOf(service.removeTranslation(1, 10, 'vi'));

      expect(error.getStatus()).toBe(400);
      expect(error.code).toBe('ORIGINAL_TRANSLATION_REQUIRED');
      expect(original.destroy).not.toHaveBeenCalled();
      expect(cache.invalidate).not.toHaveBeenCalled();
    });

    it('xóa bản dịch và cache', async () => {
      const translation = englishTranslation();
      translationModel.findOne.mockResolvedValue(translation);

      await service.removeTranslation(1, 10, 'en');

      expect(translation.destroy).toHaveBeenCalled();
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.posts);
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.categories);
    });
  });

  describe('update', () => {
    it('đổi danh mục và thumbnail, xóa file cũ sau khi lưu', async () => {
      const post = ownedPost({
        thumbnail: 'uploads/images/oldddddd-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
      });
      postModel.findByPk.mockResolvedValueOnce(post).mockResolvedValueOnce(
        ownedPost({
          categoryId: 8,
          thumbnail: 'uploads/images/newwwwww-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
        }),
      );
      categoryModel.findByPk.mockResolvedValue({ id: 8 });

      await service.update(1, 10, {
        categoryId: 8,
        thumbnail: 'uploads/images/newwwwww-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
      });

      expect(post.categoryId).toBe(8);
      expect(post.thumbnail).toBe(
        'uploads/images/newwwwww-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
      );
      expect(post.save).toHaveBeenCalled();
      expect(upload.remove).toHaveBeenCalledWith(
        'uploads/images/oldddddd-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
      );
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.posts);
    });

    it('thumbnail null thì bỏ ảnh và xóa file cũ', async () => {
      const post = ownedPost({
        thumbnail: 'uploads/images/oldddddd-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
      });
      postModel.findByPk
        .mockResolvedValueOnce(post)
        .mockResolvedValueOnce(ownedPost({ thumbnail: null }));

      await service.update(1, 10, { thumbnail: null });

      expect(post.thumbnail).toBeNull();
      expect(upload.exists).not.toHaveBeenCalled();
      expect(upload.remove).toHaveBeenCalledWith(
        'uploads/images/oldddddd-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
      );
    });
  });

  describe('remove', () => {
    it('xóa bài, thumbnail và cache', async () => {
      const post = ownedPost();
      postModel.findByPk.mockResolvedValue(post);

      await service.remove(owner, 10);

      expect(post.destroy).toHaveBeenCalled();
      expect(upload.remove).toHaveBeenCalledWith(post.thumbnail);
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.posts);
      expect(cache.invalidate).toHaveBeenCalledWith(CachePrefix.categories);
    });

    it('403 khi xóa bài của người khác', async () => {
      postModel.findByPk.mockResolvedValue(ownedPost({ userId: 99 }));
      const error = await errorOf(service.remove(owner, 10));
      expect(error.getStatus()).toBe(403);
      expect(upload.remove).not.toHaveBeenCalled();
    });
  });
});
