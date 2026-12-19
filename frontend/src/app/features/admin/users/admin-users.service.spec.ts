import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Paginated } from '../../../core/api';
import {
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminUser } from './admin-users.models';
import { AdminUsersService } from './admin-users.service';

const user: AdminUser = {
  id: 7,
  fullName: 'Nguyễn Văn An',
  email: 'owner1@blog.local',
  avatar: null,
  role: 'blog_owner',
  isActive: true,
  isSelf: false,
  postCount: 3,
  createdAt: '2026-12-01T10:00:00.000Z',
};

describe('AdminUsersService', () => {
  let service: AdminUsersService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(AdminUsersService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('list: GET /api/v1/admin/users với q, role, isActive, page; trả items và meta', () => {
    let result: Paginated<AdminUser> | undefined;
    service
      .list({ q: 'an', role: 'blog_owner', isActive: false, page: 2 })
      .subscribe((r) => (result = r));

    const req = backend.expectOne((r) => r.url === '/api/v1/admin/users');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('an');
    expect(req.request.params.get('role')).toBe('blog_owner');
    // false vẫn phải gửi: chỉ tài khoản đã khóa
    expect(req.request.params.get('isActive')).toBe('false');
    expect(req.request.params.get('page')).toBe('2');
    const meta = { page: 2, limit: 10, total: 11, totalPages: 2 };
    req.flush(apiOk([user], meta));
    expect(result).toEqual({ items: [user], meta });
  });

  it('list: không gửi tham số nào khi để trống', () => {
    service.list({}).subscribe();

    const req = backend.expectOne((r) => r.url === '/api/v1/admin/users');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(apiOk([], { page: 1, limit: 10, total: 0, totalPages: 0 }));
  });

  it('create: POST body đủ 4 trường, trả người dùng mới', () => {
    let result: AdminUser | undefined;
    const body = {
      fullName: 'Hoàng Long',
      email: 'long@blog.local',
      password: 'abc12345',
      role: 'user' as const,
    };
    service.create(body).subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(apiOk(user));
    expect(result).toEqual(user);
  });

  it('changeRole: PATCH /:id/role với body { role }', () => {
    service.changeRole(7, 'super_admin').subscribe();

    const req = backend.expectOne('/api/v1/admin/users/7/role');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ role: 'super_admin' });
    req.flush(apiOk(user));
  });

  it('setActive: PATCH /:id/status với body { isActive }', () => {
    service.setActive(7, false).subscribe();

    const req = backend.expectOne('/api/v1/admin/users/7/status');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush(apiOk(user));
  });
});
