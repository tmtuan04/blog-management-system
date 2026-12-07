/** Một dòng của `GET /admin/languages` (UC16, `AdminLanguageDto` của backend). */
export interface AdminLanguage {
  id: number;
  /** ISO 639-1, không đổi sau khi tạo */
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  /** Lớn hơn 0 thì không xóa được, chỉ tắt được */
  postTranslationCount: number;
}

/** Body `POST /admin/languages` */
export interface CreateLanguage {
  code: string;
  name: string;
  isActive: boolean;
}

/** Body `PATCH /admin/languages/:id`: không có `code` */
export type UpdateLanguage = Partial<Pick<AdminLanguage, 'name' | 'isActive'>>;
