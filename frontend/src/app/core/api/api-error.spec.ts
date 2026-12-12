import { ApiError } from './api.models';
import { isClientError } from './api-error';

const apiError = (status: number): ApiError => ({
  status,
  code: status === 0 ? 'NETWORK_ERROR' : 'TOO_MANY_REQUESTS',
  message: '',
  errors: [],
});

describe('isClientError', () => {
  it('lỗi 4xx của API: true', () => {
    expect(isClientError(apiError(400))).toBe(true);
    expect(isClientError(apiError(404))).toBe(true);
    expect(isClientError(apiError(429))).toBe(true);
  });

  it('lỗi mạng, 5xx (đã có toast của errorInterceptor), lỗi không phải ApiError: false', () => {
    expect(isClientError(apiError(0))).toBe(false);
    expect(isClientError(apiError(500))).toBe(false);
    expect(isClientError(apiError(503))).toBe(false);
    expect(isClientError(new Error('boom'))).toBe(false);
    expect(isClientError(null)).toBe(false);
  });
});
