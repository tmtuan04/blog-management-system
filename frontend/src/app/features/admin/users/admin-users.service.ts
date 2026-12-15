import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApiResponse,
  Paginated,
  toParams,
  unwrap,
  unwrapPage,
} from '../../../core/api';
import { RoleCode } from '../../../core/models/auth-user.model';
import { AdminUser, AdminUserQuery, CreateUser } from './admin-users.models';

/**
 * API quản lý người dùng (UC14, docs/phase-3-backend.md mục 4.6). Chỉ gọi API và lấy `data`,
 * trạng thái giao diện nằm trong UsersPageComponent. `/api/v1`, `Authorization` do interceptor thêm.
 */
@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);

  list(query: AdminUserQuery): Observable<Paginated<AdminUser>> {
    return this.http
      .get<ApiResponse<AdminUser[]>>('/admin/users', {
        params: toParams(query),
      })
      .pipe(unwrapPage());
  }

  create(body: CreateUser): Observable<AdminUser> {
    return this.http
      .post<ApiResponse<AdminUser>>('/admin/users', body)
      .pipe(unwrap());
  }

  /** 400 khi tự hạ quyền mình, 409 `LAST_SUPER_ADMIN` khi hạ Super Admin hoạt động cuối cùng */
  changeRole(id: number, role: RoleCode): Observable<AdminUser> {
    return this.http
      .patch<ApiResponse<AdminUser>>(`/admin/users/${id}/role`, { role })
      .pipe(unwrap());
  }

  /** `false`: khóa (thu hồi mọi phiên đăng nhập), `true`: mở khóa */
  setActive(id: number, isActive: boolean): Observable<AdminUser> {
    return this.http
      .patch<ApiResponse<AdminUser>>(`/admin/users/${id}/status`, { isActive })
      .pipe(unwrap());
  }
}
