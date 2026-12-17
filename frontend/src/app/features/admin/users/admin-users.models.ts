import { RoleCode } from '../../../core/models/auth-user.model';

/** Ba vai trò theo thứ tự hiện trong bộ lọc, modal tạo và menu đổi vai trò. */
export const USER_ROLES: readonly RoleCode[] = [
  'user',
  'blog_owner',
  'super_admin',
];

/** Một dòng của `GET /admin/users` (UC14, `AdminUserDto` của backend). Không bao giờ có mật khẩu. */
export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  /** Đường dẫn trong uploads/ hoặc URL ngoài (OAuth), `null` nếu chưa có */
  avatar: string | null;
  role: RoleCode;
  /** `false` nghĩa là tài khoản đã bị khóa */
  isActive: boolean;
  /** `true` với chính người đang đăng nhập: khóa nút đổi vai trò và khóa tài khoản */
  isSelf: boolean;
  /** Số bài là tác giả, mọi trạng thái (cả nháp) */
  postCount: number;
  createdAt: string;
}

/** Body `POST /admin/users`. Ràng buộc giống đăng ký (UC01). */
export interface CreateUser {
  fullName: string;
  email: string;
  /** Mật khẩu tạm: ít nhất 8 ký tự, có cả chữ và số */
  password: string;
  role: RoleCode;
}

/** Query `GET /admin/users`. Để `undefined` thì không gửi. */
export interface AdminUserQuery {
  /** Tên hoặc email, tối đa 100 ký tự */
  q?: string;
  role?: RoleCode;
  /** `true`: đang hoạt động, `false`: đã khóa, bỏ trống: cả hai */
  isActive?: boolean;
  page?: number;
}

export const USER_NAME_MIN = 2;
export const USER_NAME_MAX = 150;
