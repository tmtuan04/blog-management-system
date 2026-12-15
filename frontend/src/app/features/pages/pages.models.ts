/** `GET /pages/:key` (UC11, `PublicPageDto` của backend) */
export interface PublicPage {
  key: string;
  /** Theo ngôn ngữ đang chọn, thiếu thì ngôn ngữ mặc định */
  title: string;
  /** HTML đã lọc XSS khi lưu */
  content: string;
}
