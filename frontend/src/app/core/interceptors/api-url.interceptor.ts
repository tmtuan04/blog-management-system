import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { needsApiPrefix } from '../api/api-url';
import { STATIC_FILE } from '../api/http-context';

/**
 * Thêm `/api/v1` trước đường dẫn tương đối: service chỉ viết `this.http.get('/posts')`.
 * Request có `staticFile()` (ảnh trong `/uploads`) giữ nguyên đường dẫn.
 */
export const apiUrlInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(STATIC_FILE) || !needsApiPrefix(req.url)) {
    return next(req);
  }
  return next(req.clone({ url: `${environment.apiBase}${req.url}` }));
};
