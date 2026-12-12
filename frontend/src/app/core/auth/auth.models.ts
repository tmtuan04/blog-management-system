import { AuthUser } from '../models/auth-user.model';

/** `TokenPairDto`: response của `POST /auth/refresh` */
export interface TokenPair {
  /** JWT, hạn 15 phút */
  accessToken: string;
  /** Hạn 7 ngày, xoay vòng: mỗi lần refresh nhận token mới, token cũ bị thu hồi */
  refreshToken: string;
}

/** `LoginResponseDto`: response của `POST /auth/login`, `POST /auth/oauth/exchange` */
export interface LoginResponse extends TokenPair {
  user: AuthUser;
}

export interface LoginRequest {
  email: string;
  password: string;
}

/** `RegisterDto` (UC01). Mật khẩu ít nhất 8 ký tự, có cả chữ và số; tên 2-150 ký tự */
export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

/** `ResetPasswordDto` (UC03 bước 4): `token` lấy từ `/reset-password?token=` trong email */
export interface ResetPasswordRequest {
  token: string;
  password: string;
  confirmPassword: string;
}
