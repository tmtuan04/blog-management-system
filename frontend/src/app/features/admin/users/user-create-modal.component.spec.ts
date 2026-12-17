import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminUser } from './admin-users.models';
import { UserCreateModalComponent } from './user-create-modal.component';

const created: AdminUser = {
  id: 9,
  fullName: 'Hoàng Long',
  email: 'long@blog.local',
  avatar: null,
  role: 'blog_owner',
  isActive: true,
  isSelf: false,
  postCount: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
};

describe('UserCreateModalComponent', () => {
  let fixture: ComponentFixture<UserCreateModalComponent>;
  let backend: HttpTestingController;
  const close = vi.fn();

  beforeEach(() => {
    close.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideApiTesting(),
        { provide: NgbActiveModal, useValue: { close, dismiss: vi.fn() } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UserCreateModalComponent);
    fixture.detectChanges();
  });

  afterEach(() => backend.verify());

  const root = () => fixture.nativeElement as HTMLElement;
  const field = (id: string) =>
    root().querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;

  function type(id: string, value: string): void {
    const el = field(id);
    el.value = value;
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input'));
  }

  function submit(): void {
    root()
      .querySelector<HTMLFormElement>('form')!
      .dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function fill(): void {
    type('createUserName', '  Hoàng Long ');
    type('createUserEmail', ' long@blog.local ');
    type('createUserPassword', 'abc12345');
    type('createUserRole', 'blog_owner');
  }

  it('có 3 vai trò, mặc định là "Người dùng"', () => {
    const options = Array.from(
      field('createUserRole').querySelectorAll('option'),
    ).map((o) => o.value);

    expect(options).toEqual(['user', 'blog_owner', 'super_admin']);
    expect((field('createUserRole') as HTMLSelectElement).value).toBe('user');
  });

  it('form trống: đánh dấu lỗi cả 3 ô, không gọi API', () => {
    submit();

    for (const id of [
      'createUserName',
      'createUserEmail',
      'createUserPassword',
    ]) {
      expect(field(id).classList).toContain('is-invalid');
    }
    backend.expectNone('/api/v1/admin/users');
  });

  it('họ tên 1 ký tự: câu "từ 2 đến 150 ký tự" dưới ô họ tên, không gọi API', () => {
    fill();
    type('createUserName', 'A');
    submit();

    expect(root().querySelector('#createUserNameError')?.textContent).toContain(
      'validation.full_name',
    );
    backend.expectNone('/api/v1/admin/users');
  });

  it('đang gửi: khóa nút X và nút Hủy; API lỗi thì mở lại', () => {
    const closeButtons = () =>
      Array.from(
        root().querySelectorAll<HTMLButtonElement>(
          '.btn-close, .btn-outline-secondary',
        ),
      ).map((button) => button.disabled);
    fill();
    expect(closeButtons()).toEqual([false, false]);
    submit();

    expect(closeButtons()).toEqual([true, true]);
    backend
      .expectOne('/api/v1/admin/users')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    fixture.detectChanges();
    expect(closeButtons()).toEqual([false, false]);
  });

  it('mật khẩu yếu (chỉ có chữ) báo lỗi ở ô mật khẩu', () => {
    fill();
    type('createUserPassword', 'abcdefgh');
    submit();

    expect(field('createUserPassword').classList).toContain('is-invalid');
    backend.expectNone('/api/v1/admin/users');
  });

  it('gửi họ tên và email đã trim, xong thì đóng modal và trả người dùng mới', () => {
    fill();
    submit();

    const req = backend.expectOne('/api/v1/admin/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      fullName: 'Hoàng Long',
      email: 'long@blog.local',
      password: 'abc12345',
      role: 'blog_owner',
    });
    req.flush(apiOk(created));
    expect(close).toHaveBeenCalledWith(created);
  });

  it('email đã có (409 CONFLICT): câu "Email này đã được đăng ký" dưới ô email, modal giữ mở', () => {
    fill();
    submit();

    backend
      .expectOne('/api/v1/admin/users')
      .flush(
        apiFail('CONFLICT', 'Email này đã được đăng ký.', [
          { field: 'email', message: 'Email này đã được đăng ký.' },
        ]),
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(field('createUserEmail').classList).toContain('is-invalid');
    expect(
      root().querySelector('#createUserEmailError')?.textContent,
    ).toContain('validation.email_taken');
    expect(close).not.toHaveBeenCalled();
  });

  it('lỗi 400 ở field password hiện dưới ô mật khẩu', () => {
    fill();
    submit();

    backend
      .expectOne('/api/v1/admin/users')
      .flush(
        apiFail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
          { field: 'password', message: 'Mật khẩu quá yếu.' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    expect(
      root().querySelector('#createUserPasswordError')?.textContent,
    ).toContain('Mật khẩu quá yếu.');
  });

  it('429 (không thuộc ô nào) hiện .alert-inline trong modal', () => {
    fill();
    submit();

    backend
      .expectOne('/api/v1/admin/users')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    fixture.detectChanges();

    expect(root().querySelector('.alert-inline')?.textContent).toContain(
      'error.too_many_requests',
    );
  });
});
