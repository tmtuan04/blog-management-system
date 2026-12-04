import { RoleCode } from '../../core/models/auth-user.model';

/** Hồ sơ của người đang đăng nhập, theo `ProfileResponseDto` (`GET`, `PATCH /profile`). */
export interface Profile {
  fullName: string;
  /** Chỉ xem, không tự đổi được */
  email: string;
  /** Đường dẫn trong uploads/ (hiện qua pipe `uploadUrl`), `null` nếu chưa có */
  avatar: string | null;
  /** Chỉ xem, không tự đổi được */
  role: RoleCode;
  /** `false`: tài khoản OAuth chưa đặt mật khẩu, không cần nhập mật khẩu hiện tại khi đổi */
  hasPassword: boolean;
}

/** Body của `PATCH /profile/password`, theo `ChangePasswordDto`. */
export interface ChangePasswordRequest {
  /** Bắt buộc khi `hasPassword = true`, bỏ hẳn khi `false` */
  currentPassword?: string;
  newPassword: string;
  confirmPassword: string;
}

/** Kết quả `POST /profile/avatar`, theo `UploadResponseDto`. */
export interface UploadResult {
  /** Đường dẫn trong uploads/, lưu vào `Profile.avatar` */
  path: string;
  /** URL đầy đủ do backend dựng. Frontend hiện ảnh bằng `path` + pipe `uploadUrl` */
  url: string;
}
