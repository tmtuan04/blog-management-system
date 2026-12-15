import { ApiError } from '../../core/api';
import { authFormErrorKey } from './auth-form-error';

const err = (status: number, code: ApiError['code']): ApiError => ({
  status,
  code,
  message: 'x',
  errors: [],
});

describe('authFormErrorKey', () => {
  it('lỗi mạng, 5xx: không hiện trên form (đã có toast)', () => {
    expect(authFormErrorKey(err(0, 'NETWORK_ERROR'))).toBeNull();
    expect(authFormErrorKey(err(500, 'INTERNAL_ERROR'))).toBeNull();
  });

  it('429 dùng câu chung, không phải câu "15 phút" của đăng nhập', () => {
    expect(authFormErrorKey(err(429, 'TOO_MANY_REQUESTS'))).toBe(
      'error.too_many_requests',
    );
  });

  it('lỗi 4xx khác theo error.<code>', () => {
    expect(authFormErrorKey(err(400, 'RESET_TOKEN_INVALID'))).toBe(
      'error.reset_token_invalid',
    );
  });
});
