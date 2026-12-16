/** Một dòng của `GET /admin/pages` (UC18, `AdminPageListItemDto` của backend) */
export interface AdminPageListItem {
  key: string;
  /** Theo ngôn ngữ mặc định */
  title: string;
  /** Mã các ngôn ngữ đang hoạt động đã có nội dung, mặc định đứng đầu */
  languages: string[];
  isVisible: boolean;
  updatedAt: string;
}

/** Một tab ngôn ngữ. Chưa có nội dung thì `title`, `content` là chuỗi rỗng */
export interface AdminPageTranslation {
  code: string;
  name: string;
  isDefault: boolean;
  title: string;
  content: string;
}

/** `GET /admin/pages/:key` và kết quả của `PUT` */
export interface AdminPage {
  key: string;
  isVisible: boolean;
  updatedAt: string;
  /** Mỗi ngôn ngữ đang hoạt động một phần tử, mặc định đứng đầu */
  translations: AdminPageTranslation[];
}

/** Body `PUT /admin/pages/:key`: lưu mọi tab một lần */
export interface SavePage {
  isVisible: boolean;
  translations: Pick<AdminPageTranslation, 'code' | 'title' | 'content'>[];
}
