import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  apiOk,
  provideApiTesting,
} from '../../core/testing/provide-api-testing';
import { Profile } from './profile.models';
import { ProfileService } from './profile.service';

const profile: Profile = {
  fullName: 'Nguyễn Văn An',
  email: 'owner1@blog.local',
  avatar: null,
  role: 'blog_owner',
  hasPassword: true,
};

describe('ProfileService', () => {
  let service: ProfileService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(ProfileService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('get: GET /api/v1/profile, trả về data', () => {
    let result: Profile | undefined;
    service.get().subscribe((p) => (result = p));

    const req = backend.expectOne('/api/v1/profile');
    expect(req.request.method).toBe('GET');
    req.flush(apiOk(profile));

    expect(result).toEqual(profile);
  });

  it('update: PATCH /api/v1/profile chỉ gửi fullName', () => {
    service.update('Tên mới').subscribe();

    const req = backend.expectOne('/api/v1/profile');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ fullName: 'Tên mới' });
    req.flush(apiOk({ ...profile, fullName: 'Tên mới' }));
  });

  it('uploadAvatar: POST multipart, field file', () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    let path: string | undefined;
    service.uploadAvatar(file).subscribe((r) => (path = r.path));

    const req = backend.expectOne('/api/v1/profile/avatar');
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('file')).toBe(file);
    req.flush(
      apiOk({
        path: 'uploads/avatars/a.png',
        url: 'http://x/uploads/avatars/a.png',
      }),
    );

    expect(path).toBe('uploads/avatars/a.png');
  });

  it('changePassword: PATCH /api/v1/profile/password với body nguyên vẹn', () => {
    const body = {
      currentPassword: 'Password123',
      newPassword: 'Matkhaumoi1',
      confirmPassword: 'Matkhaumoi1',
    };
    let done = false;
    service.changePassword(body).subscribe(() => (done = true));

    const req = backend.expectOne('/api/v1/profile/password');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual(body);
    req.flush(apiOk(null));

    expect(done).toBe(true);
  });
});
