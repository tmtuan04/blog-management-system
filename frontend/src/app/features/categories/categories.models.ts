import { PublicCategory } from '../../core/models/category.model';

/**
 * Chi tiết danh mục của `GET /categories/:slug` (`PublicCategoryDetailDto` của backend).
 * Tên, slug theo ngôn ngữ đang chọn. `translations`: slug ở từng ngôn ngữ, để đổi ngôn ngữ thì
 * chuyển sang đúng slug của danh mục đó (UC09, docs/phase-4-frontend.md mục 3.4).
 */
export interface CategoryDetail extends PublicCategory {
  translations: { code: string; slug: string }[];
}
