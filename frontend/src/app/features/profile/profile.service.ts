import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiResponse, unwrap } from '../../core/api';
import { ChangePasswordRequest, Profile, UploadResult } from './profile.models';

/**
 * API hồ sơ cá nhân (UC12, docs/phase-3-backend.md bảng route `/profile`).
 * Chỉ gọi API và lấy `data`, không giữ trạng thái giao diện: trạng thái nằm trong ProfilePageComponent.
 * `/api/v1`, `Authorization`, `Accept-Language` do interceptor thêm.
 */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  get(): Observable<Profile> {
    return this.http.get<ApiResponse<Profile>>('/profile').pipe(unwrap());
  }

  /** Chỉ sửa được họ tên. Trả hồ sơ sau khi sửa */
  update(fullName: string): Observable<Profile> {
    return this.http
      .patch<ApiResponse<Profile>>('/profile', { fullName })
      .pipe(unwrap());
  }

  /** Multipart, field `file`. Backend kiểm tra lại đuôi và 2MB, xóa ảnh cũ */
  uploadAvatar(file: File): Observable<UploadResult> {
    const body = new FormData();
    body.append('file', file);
    return this.http
      .post<ApiResponse<UploadResult>>('/profile/avatar', body)
      .pipe(unwrap());
  }

  /** Thành công thì backend thu hồi mọi refresh token: phiên hiện tại không refresh được nữa */
  changePassword(body: ChangePasswordRequest): Observable<void> {
    return this.http
      .patch<ApiResponse<null>>('/profile/password', body)
      .pipe(map(() => undefined));
  }
}
