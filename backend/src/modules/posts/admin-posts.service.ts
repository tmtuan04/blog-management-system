import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Includeable, Op, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AppException, ErrorCode } from '../../common/errors';
import {
  hasRichTextContent,
  sanitizeRichText,
} from '../../common/utils/html-sanitize';
import { Paginated, paginate, toOffset } from '../../common/utils/paginate';
import { CachePrefix } from '../../common/utils/redis-keys';
import { generateUniqueSlug } from '../../common/utils/slug';
import { escapeLike } from '../../common/utils/sql';
import type { AuthUser } from '../../common/types/request-context';
import { CacheService } from '../../infra/redis/cache.service';
import { UploadService } from '../../infra/upload/upload.service';
import { CategoryTranslation } from '../categories/models/category-translation.model';
import { Category } from '../categories/models/category.model';
import { Language } from '../languages/models/language.model';
import { User } from '../users/models/user.model';
import {
  AdminPostCountsQueryDto,
  AdminPostQueryDto,
} from './dto/admin-post-query.dto';
import {
  AdminPostAuthorDto,
  AdminPostCategoryDto,
  AdminPostCountsDto,
  AdminPostDetailDto,
  AdminPostListItemDto,
  AdminPostTranslationDto,
} from './dto/admin-post-response.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { CreateTranslationDto } from './dto/create-translation.dto';
import { CATEGORY_MESSAGE, THUMBNAIL_MESSAGE } from './dto/post-fields';
import { TranslationFieldsDto } from './dto/translation-fields.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { UpdateTranslationDto } from './dto/update-translation.dto';
import { PostStatus, PostTranslation } from './models/post-translation.model';
import { Post } from './models/post.model';

const CONTENT_MESSAGE = 'Nhập nội dung bài viết.';
/** Trạng thái bản gốc của một bài (bản dịch ở ngôn ngữ gốc) */
const ORIGINAL_STATUS =
  '(SELECT pt.status FROM post_translations pt WHERE pt.post_id = `Post`.`id` AND pt.language_id = `Post`.`language_id`)';
const TRANSLATION_EXISTS_MESSAGE = 'Bài viết đã có bản dịch ở ngôn ngữ này.';

/** Giá trị ghi vào post_translations sau khi lọc HTML và sinh slug */
interface PreparedTranslation {
  languageId: number;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  status: PostStatus;
  publishedAt: Date | null;
}

/**
 * Include để map ra DTO. Danh sách không cần `content` của bản dịch (cột
 * MEDIUMTEXT) nên bỏ đi cho nhẹ.
 */
function postInclude(withContent: boolean): Includeable[] {
  return [
    { model: Language, attributes: ['id', 'code'] },
    { model: User, attributes: ['id', 'fullName'] },
    {
      model: PostTranslation,
      attributes: withContent ? undefined : { exclude: ['content'] },
      include: [{ model: Language, attributes: ['id', 'code'] }],
    },
    {
      model: Category,
      attributes: ['id'],
      include: [
        {
          model: CategoryTranslation,
          attributes: ['name'],
          include: [{ model: Language, attributes: ['id', 'isDefault'] }],
        },
      ],
    },
  ];
}

/**
 * UC13 - Quản lý bài viết (phase 3 doc mục 4.5). Blog Owner chỉ làm việc với bài
 * của mình. Super Admin còn xem danh sách, gỡ và xóa được bài của người khác,
 * trừ bài mà mọi bản dịch đều là nháp; không xem chi tiết, không sửa nội dung.
 */
@Injectable()
export class AdminPostsService {
  constructor(
    @InjectModel(Post) private readonly postModel: typeof Post,
    @InjectModel(PostTranslation)
    private readonly translationModel: typeof PostTranslation,
    @InjectModel(Language) private readonly languageModel: typeof Language,
    @InjectModel(Category) private readonly categoryModel: typeof Category,
    private readonly sequelize: Sequelize,
    private readonly cache: CacheService,
    private readonly upload: UploadService,
  ) {}

  /** GET /admin/posts */
  async list(
    viewer: AuthUser,
    query: AdminPostQueryDto,
  ): Promise<Paginated<AdminPostListItemDto>> {
    const conditions = this.filterConditions(viewer, query);
    if (query.status) {
      conditions.push(
        this.translationExists(
          `pt.language_id = \`Post\`.\`language_id\` AND pt.status = ${this.sequelize.escape(query.status)}`,
        ),
      );
    }

    const { rows, count } = await this.postModel.findAndCountAll({
      attributes: ['id'],
      where: { [Op.and]: conditions },
      order: [
        // updatedAt lớn nhất giữa bài và các bản dịch, khớp với cột "Cập nhật"
        [
          Sequelize.literal(
            `GREATEST(\`Post\`.\`updated_at\`, COALESCE((SELECT MAX(pt.updated_at) FROM post_translations pt WHERE pt.post_id = \`Post\`.\`id\` AND ${this.visibleTranslation(viewer)}), \`Post\`.\`updated_at\`))`,
          ),
          'DESC',
        ],
        ['id', 'DESC'],
      ],
      ...toOffset(query),
    });

    const ids = rows.map((row) => row.id);
    const posts = ids.length
      ? await this.postModel.findAll({
          where: { id: ids },
          include: postInclude(false),
        })
      : [];
    const byId = new Map(posts.map((post) => [post.id, post]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((post): post is Post => post !== undefined)
      .map((post) => this.toListItem(post, viewer));

    return paginate(items, count, query);
  }

  /**
   * GET /admin/posts/counts: số bài theo trạng thái bản gốc, cho số đếm trên
   * tab trạng thái của màn danh sách. Cùng bộ lọc với `list()` trừ `status`,
   * để tab đang chọn khớp với `meta.total` của danh sách.
   */
  async counts(
    viewer: AuthUser,
    query: AdminPostCountsQueryDto,
  ): Promise<AdminPostCountsDto> {
    const rows = (await this.postModel.findAll({
      attributes: [
        [Sequelize.literal(ORIGINAL_STATUS), 'status'],
        [Sequelize.fn('COUNT', Sequelize.col('Post.id')), 'total'],
      ],
      where: { [Op.and]: this.filterConditions(viewer, query) },
      group: ['status'],
      raw: true,
    })) as unknown as { status: PostStatus | null; total: number | string }[];

    const counts: AdminPostCountsDto = {
      all: 0,
      draft: 0,
      published: 0,
      archived: 0,
    };
    for (const row of rows) {
      const total = Number(row.total);
      counts.all += total;
      if (row.status) counts[row.status] += total;
    }
    return counts;
  }

  /**
   * GET /admin/posts/authors: tác giả của các bài Super Admin thấy trong danh
   * sách, cho ô lọc tác giả.
   */
  async authors(viewer: AuthUser): Promise<AdminPostAuthorDto[]> {
    const rows = await this.postModel.findAll({
      attributes: ['userId'],
      where: { [Op.and]: this.filterConditions(viewer, {}) },
      include: [{ model: User, attributes: ['id', 'fullName'] }],
      group: ['Post.user_id', 'author.id', 'author.full_name'],
      order: [
        [Sequelize.col('author.full_name'), 'ASC'],
        ['userId', 'ASC'],
      ],
    });
    return rows.map((row) => this.toAuthor(row));
  }

  /**
   * POST /admin/posts: tạo bài và bản gốc trong cùng một transaction (bài không
   * có bản gốc là dữ liệu sai). Bản dịch thêm sau bằng
   * `POST /admin/posts/:id/translations`, mỗi bản một request: một bản lỗi
   * không làm mất bài và các bản đã lưu.
   */
  async create(
    userId: number,
    dto: CreatePostDto,
  ): Promise<AdminPostDetailDto> {
    // Kiểm tra trước khi mở transaction để transaction ngắn
    const language = await this.resolveActiveLanguage(
      dto.languageCode,
      'languageCode',
    );
    await this.assertCategory(dto.categoryId);
    if (dto.thumbnail) {
      await this.assertThumbnail(dto.thumbnail);
    }
    const original = await this.prepareTranslation(
      dto.translation,
      language.id,
      'translation',
    );

    const postId = await this.sequelize.transaction(async (transaction) => {
      const post = await this.postModel.create(
        {
          userId,
          languageId: language.id,
          categoryId: dto.categoryId,
          thumbnail: dto.thumbnail ?? null,
        },
        { transaction },
      );
      await this.translationModel.create(
        { postId: post.id, ...original },
        { transaction },
      );
      return post.id;
    });

    await this.invalidateCache();
    return this.findOne(userId, postId);
  }

  /** GET /admin/posts/:id: mọi bản dịch, kể cả ở ngôn ngữ đã tắt */
  async findOne(userId: number, id: number): Promise<AdminPostDetailDto> {
    const post = await this.findOwnedPost(userId, id, true);
    return this.toDetail(post);
  }

  /** PATCH /admin/posts/:id: danh mục, thumbnail */
  async update(
    userId: number,
    id: number,
    dto: UpdatePostDto,
  ): Promise<AdminPostDetailDto> {
    const post = await this.findOwnedPost(userId, id);
    const oldThumbnail = post.thumbnail;

    if (dto.categoryId !== undefined) {
      await this.assertCategory(dto.categoryId);
      post.categoryId = dto.categoryId;
    }
    // undefined: giữ ảnh cũ, null: bỏ ảnh, chuỗi: đổi ảnh
    if (dto.thumbnail !== undefined) {
      if (dto.thumbnail !== null) {
        await this.assertThumbnail(dto.thumbnail);
      }
      post.thumbnail = dto.thumbnail;
    }
    await post.save();

    // Lưu DB xong mới xóa file, lưu lỗi thì ảnh cũ vẫn còn
    if (oldThumbnail && oldThumbnail !== post.thumbnail) {
      await this.upload.remove(oldThumbnail);
    }
    await this.invalidateCache();
    return this.findOne(userId, id);
  }

  /**
   * PATCH /admin/posts/:id/archive: Super Admin gỡ bài khỏi blog. Mọi bản dịch
   * đang `published` chuyển sang `archived`, bản nháp giữ nguyên. Gọi lại khi
   * không còn bản nào đang đăng thì không đổi gì.
   */
  async archive(viewer: AuthUser, id: number): Promise<void> {
    const post = await this.findManageablePost(viewer, id);
    await this.translationModel.update(
      { status: 'archived' },
      { where: { postId: post.id, status: 'published' } },
    );
    await this.invalidateCache();
  }

  /** DELETE /admin/posts/:id: bản dịch và bình luận xóa theo FK CASCADE */
  async remove(viewer: AuthUser, id: number): Promise<void> {
    const post = await this.findManageablePost(viewer, id);
    await post.destroy();
    await this.upload.remove(post.thumbnail);
    await this.invalidateCache();
  }

  /** POST /admin/posts/:id/translations */
  async addTranslation(
    userId: number,
    id: number,
    dto: CreateTranslationDto,
  ): Promise<AdminPostDetailDto> {
    const post = await this.findOwnedPost(userId, id);
    const language = await this.resolveActiveLanguage(
      dto.languageCode,
      'languageCode',
    );
    const existing = await this.translationModel.findOne({
      where: { postId: post.id, languageId: language.id },
      attributes: ['id'],
    });
    if (existing) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        TRANSLATION_EXISTS_MESSAGE,
        [{ field: 'languageCode', message: TRANSLATION_EXISTS_MESSAGE }],
      );
    }
    const prepared = await this.prepareTranslation(dto, language.id);
    await this.translationModel.create({ postId: post.id, ...prepared });

    await this.invalidateCache();
    return this.findOne(userId, post.id);
  }

  /**
   * PATCH /admin/posts/:id/translations/:code. `published_at` chỉ ghi lần đầu
   * chuyển sang published. Bản dịch ở ngôn ngữ đã tắt vẫn sửa được.
   */
  async updateTranslation(
    userId: number,
    id: number,
    code: string,
    dto: UpdateTranslationDto,
  ): Promise<AdminPostDetailDto> {
    const post = await this.findOwnedPost(userId, id);
    const translation = await this.findTranslation(post.id, code);

    // IsOptional cho qua cả null nên kiểm tra kiểu thay vì so với undefined
    if (typeof dto.title === 'string' && dto.title !== translation.title) {
      translation.slug = await generateUniqueSlug(
        dto.title,
        translation.languageId,
        this.translationModel,
        { excludeId: translation.id },
      );
      translation.title = dto.title;
    }
    if (dto.excerpt !== undefined) {
      translation.excerpt = dto.excerpt || null;
    }
    if (typeof dto.content === 'string') {
      translation.content = this.sanitizeContent(dto.content, 'content');
    }
    if (dto.status) {
      translation.status = dto.status;
      if (dto.status === 'published' && !translation.publishedAt) {
        translation.publishedAt = new Date();
      }
    }
    await translation.save();

    await this.invalidateCache();
    return this.findOne(userId, post.id);
  }

  /** DELETE /admin/posts/:id/translations/:code: bình luận xóa theo FK CASCADE */
  async removeTranslation(
    userId: number,
    id: number,
    code: string,
  ): Promise<void> {
    const post = await this.findOwnedPost(userId, id);
    const translation = await this.findTranslation(post.id, code);
    if (translation.languageId === post.languageId) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ORIGINAL_TRANSLATION_REQUIRED,
        'Bản gốc không xóa riêng được. Muốn bỏ bài thì xóa cả bài viết.',
      );
    }
    await translation.destroy();
    await this.invalidateCache();
  }

  /** Không có → 404. Bài của người khác → 403 */
  private async findOwnedPost(
    userId: number,
    id: number,
    withDetails = false,
  ): Promise<Post> {
    const post = await this.postModel.findByPk(id, {
      include: withDetails ? postInclude(true) : undefined,
    });
    if (!post) {
      throw AppException.notFound('Không tìm thấy bài viết');
    }
    if (post.userId !== userId) {
      throw AppException.forbidden('Bạn chỉ quản lý được bài viết của mình');
    }
    return post;
  }

  /**
   * Bài gỡ, xóa được: bài của mình, hoặc với Super Admin là bài của người khác
   * đã có bản dịch không phải nháp (đúng những bài thấy trong danh sách).
   */
  private async findManageablePost(
    viewer: AuthUser,
    id: number,
  ): Promise<Post> {
    if (viewer.role !== 'super_admin') {
      return this.findOwnedPost(viewer.id, id);
    }
    const post = await this.postModel.findByPk(id);
    if (!post) {
      throw AppException.notFound('Không tìm thấy bài viết');
    }
    if (post.userId !== viewer.id) {
      const visible = await this.translationModel.findOne({
        where: { postId: post.id, status: { [Op.ne]: 'draft' } },
        attributes: ['id'],
      });
      if (!visible) {
        throw AppException.forbidden(
          'Bài viết của người khác đang là bản nháp nên không quản lý được',
        );
      }
    }
    return post;
  }

  /** Bản dịch của bài theo mã ngôn ngữ. Không có → 404 */
  private async findTranslation(
    postId: number,
    code: string,
  ): Promise<PostTranslation> {
    const translation = await this.translationModel.findOne({
      where: { postId },
      include: [
        { model: Language, attributes: ['id', 'code'], where: { code } },
      ],
    });
    if (!translation) {
      throw AppException.notFound('Không tìm thấy bản dịch');
    }
    return translation;
  }

  /** Mã ngôn ngữ → Language. Không có hoặc đã tắt thì báo lỗi ở `field` */
  private async resolveActiveLanguage(
    code: string,
    field: string,
  ): Promise<Language> {
    const language = await this.languageModel.findOne({
      where: { code, isActive: true },
    });
    if (!language) {
      throw AppException.validation([
        { field, message: 'Ngôn ngữ không tồn tại hoặc đã tắt.' },
      ]);
    }
    return language;
  }

  private async assertCategory(categoryId: number): Promise<void> {
    const category = await this.categoryModel.findByPk(categoryId, {
      attributes: ['id'],
    });
    if (!category) {
      throw AppException.validation([
        { field: 'categoryId', message: CATEGORY_MESSAGE },
      ]);
    }
  }

  /** File phải tồn tại trong uploads/images (phase 3 doc mục 3.6) */
  private async assertThumbnail(path: string): Promise<void> {
    if (!(await this.upload.exists(path))) {
      throw AppException.validation([
        { field: 'thumbnail', message: THUMBNAIL_MESSAGE },
      ]);
    }
  }

  /**
   * Lọc HTML, sinh slug duy nhất trong ngôn ngữ, ghi publishedAt nếu đăng ngay.
   * `fieldPrefix` để lỗi ghi đúng field, ví dụ `translation.content`.
   */
  private async prepareTranslation(
    fields: TranslationFieldsDto,
    languageId: number,
    fieldPrefix?: string,
  ): Promise<PreparedTranslation> {
    const content = this.sanitizeContent(
      fields.content,
      fieldPrefix ? `${fieldPrefix}.content` : 'content',
    );
    return {
      languageId,
      title: fields.title,
      slug: await generateUniqueSlug(
        fields.title,
        languageId,
        this.translationModel,
      ),
      excerpt: fields.excerpt || null,
      content,
      status: fields.status,
      publishedAt: fields.status === 'published' ? new Date() : null,
    };
  }

  /** Lọc XSS, không còn chữ hay ảnh thì báo lỗi ở `field` (mục 3.7) */
  private sanitizeContent(html: string, field: string): string {
    const content = sanitizeRichText(html);
    if (!hasRichTextContent(content)) {
      throw AppException.validation([{ field, message: CONTENT_MESSAGE }]);
    }
    return content;
  }

  /** Bài và bản dịch đổi thì số bài theo danh mục cũng đổi (mục 3.5) */
  private async invalidateCache(): Promise<void> {
    await Promise.all([
      this.cache.invalidate(CachePrefix.posts),
      this.cache.invalidate(CachePrefix.categories),
    ]);
  }

  /**
   * Điều kiện lọc dùng chung cho `list()` và `counts()`: bài được
   * thấy, tác giả, danh mục, ngôn ngữ có bản dịch, từ khóa trong tiêu đề. Lọc theo bản dịch
   * bằng EXISTS: include + where sẽ làm sai số đếm và chỉ trả về một phần bản
   * dịch của mỗi bài.
   */
  private filterConditions(
    viewer: AuthUser,
    query: AdminPostCountsQueryDto,
  ): WhereOptions[] {
    const visible = this.visibleTranslation(viewer);
    const conditions: WhereOptions[] = [
      viewer.role === 'super_admin'
        ? this.translationExists(visible)
        : { userId: viewer.id },
    ];
    if (query.authorId) {
      conditions.push({ userId: query.authorId });
    }
    if (query.categoryId) {
      conditions.push({ categoryId: query.categoryId });
    }
    if (query.language) {
      conditions.push(
        this.translationExists(
          `pt.language_id = (SELECT l.id FROM languages l WHERE l.code = ${this.sequelize.escape(query.language)}) AND ${visible}`,
        ),
      );
    }
    if (query.q) {
      conditions.push(
        this.translationExists(
          `pt.title LIKE ${this.sequelize.escape(`%${escapeLike(query.q)}%`)} AND ${visible}`,
        ),
      );
    }
    return conditions;
  }

  /**
   * Điều kiện SQL cho bản dịch `pt` mà người xem được thấy. Bản nháp của người
   * khác bị ẩn với Super Admin; Blog Owner chỉ có bài của mình nên thấy hết.
   */
  private visibleTranslation(viewer: AuthUser): string {
    return viewer.role === 'super_admin'
      ? `(\`Post\`.\`user_id\` = ${this.sequelize.escape(viewer.id)} OR pt.status <> 'draft')`
      : 'TRUE';
  }

  private translationExists(condition: string) {
    return Sequelize.literal(
      `EXISTS (SELECT 1 FROM post_translations pt WHERE pt.post_id = \`Post\`.\`id\` AND ${condition})`,
    );
  }

  /** Bản gốc đứng đầu, các bản còn lại theo mã ngôn ngữ */
  private sortTranslations(post: Post): PostTranslation[] {
    return [...(post.translations ?? [])].sort((a, b) => {
      if (a.languageId === post.languageId) return -1;
      if (b.languageId === post.languageId) return 1;
      return (a.language?.code ?? '').localeCompare(b.language?.code ?? '');
    });
  }

  /** Tên danh mục theo ngôn ngữ mặc định */
  private toCategory(post: Post): AdminPostCategoryDto {
    const translations = post.category?.translations ?? [];
    const name =
      translations.find((translation) => translation.language?.isDefault)
        ?.name ??
      translations[0]?.name ??
      '';
    return { id: post.categoryId, name };
  }

  private toAuthor(post: Post): AdminPostAuthorDto {
    return { id: post.userId, fullName: post.author?.fullName ?? '' };
  }

  private toListItem(post: Post, viewer: AuthUser): AdminPostListItemDto {
    // Bản nháp của người khác không trả về, khớp với visibleTranslation()
    const translations = this.sortTranslations(post).filter(
      (translation) =>
        post.userId === viewer.id || translation.status !== 'draft',
    );
    const updatedAt = Math.max(
      post.updatedAt.getTime(),
      ...translations.map((translation) => translation.updatedAt.getTime()),
    );
    return {
      id: post.id,
      title: translations[0]?.title ?? '',
      languageCode: post.language?.code ?? '',
      author: this.toAuthor(post),
      category: this.toCategory(post),
      thumbnail: post.thumbnail,
      translations: translations.map((translation) => ({
        code: translation.language?.code ?? '',
        status: translation.status,
        slug: translation.slug,
      })),
      updatedAt: new Date(updatedAt),
    };
  }

  private toDetail(post: Post): AdminPostDetailDto {
    return {
      id: post.id,
      languageCode: post.language?.code ?? '',
      category: this.toCategory(post),
      thumbnail: post.thumbnail,
      translations: this.sortTranslations(post).map(
        (translation): AdminPostTranslationDto => ({
          code: translation.language?.code ?? '',
          isOriginal: translation.languageId === post.languageId,
          title: translation.title,
          slug: translation.slug,
          excerpt: translation.excerpt,
          content: translation.content,
          status: translation.status,
          viewCount: translation.viewCount,
          publishedAt: translation.publishedAt,
          updatedAt: translation.updatedAt,
        }),
      ),
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    };
  }
}
