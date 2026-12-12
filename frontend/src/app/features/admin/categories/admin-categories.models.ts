/** Tên và slug của danh mục ở một ngôn ngữ (`CategoryTranslationItemDto`). */
export interface CategoryTranslation {
  /** Mã ngôn ngữ, ví dụ `vi` */
  code: string;
  name: string;
  slug: string;
}

/** Một dòng của `GET /admin/categories` (UC15, `AdminCategoryDto` của backend). */
export interface AdminCategory {
  id: number;
  /** Ngôn ngữ mặc định đứng đầu. Ngôn ngữ chưa có tên thì không có trong mảng; có thể có cả ngôn ngữ đã tắt */
  translations: CategoryTranslation[];
  /** Số bài thuộc danh mục, mọi trạng thái. Lớn hơn 0 thì không xóa được */
  postCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Body `POST` và `PATCH /admin/categories`: tên theo mã ngôn ngữ.
 * Khi sửa, gửi `''` thì xóa tên ở ngôn ngữ đó (trừ ngôn ngữ mặc định); không gửi thì giữ nguyên.
 */
export interface SaveCategory {
  names: Record<string, string>;
}

/** Query của `GET /admin/categories` (`AdminCategoryQueryDto`) */
export interface AdminCategoryQuery {
  /** Tìm trong tên ở mọi ngôn ngữ, tối đa 100 ký tự */
  q?: string;
  page?: number;
}

/** Độ dài tên danh mục, theo `SaveCategoryDto` của backend */
export const CATEGORY_NAME_MIN = 2;
export const CATEGORY_NAME_MAX = 150;
