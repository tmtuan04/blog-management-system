import { Params } from '@angular/router';

/** Key trong sessionStorage: chỉ sống trong tab đang đăng nhập Google / GitHub */
export const OAUTH_RETURN_URL_KEY = 'auth.oauthReturnUrl';

/**
 * Chỉ quay về đường dẫn trong app (`/admin/posts?page=2`). URL ngoài (`//evil.com`, `https://...`),
 * `/login` hay rỗng thì về `/`, để link đăng nhập không bị dùng để chuyển người dùng sang trang khác.
 */
export function safeReturnUrl(url: string | null | undefined): string {
  if (!url || !url.startsWith('/') || /^\/[/\\]/.test(url)) return '/';
  if (/^\/login(?:[/?#]|$)/.test(url)) return '/';
  return url;
}

/** Query string cho link tới `/login`, `/register`. Quay về `/` là mặc định nên không cần gắn. */
export function returnUrlParams(url: string | null | undefined): Params {
  const returnUrl = safeReturnUrl(url);
  return returnUrl === '/' ? {} : { returnUrl };
}

/**
 * Nhớ trang cần quay về trước khi rời app sang Google / GitHub: backend chuyển về `/oauth/callback`
 * không kèm `returnUrl`. Luôn ghi đè hoặc xóa giá trị của lần đăng nhập bỏ dở trước đó.
 */
export function rememberOauthReturnUrl(url: string | null | undefined): void {
  const returnUrl = safeReturnUrl(url);
  try {
    if (returnUrl === '/') sessionStorage.removeItem(OAUTH_RETURN_URL_KEY);
    else sessionStorage.setItem(OAUTH_RETURN_URL_KEY, returnUrl);
  } catch {
    // Trình duyệt chặn sessionStorage: đăng nhập xong về `/`
  }
}

/** Lấy trang cần quay về rồi xóa, mỗi lần đăng nhập chỉ dùng một lần. */
export function takeOauthReturnUrl(): string {
  try {
    const url = sessionStorage.getItem(OAUTH_RETURN_URL_KEY);
    sessionStorage.removeItem(OAUTH_RETURN_URL_KEY);
    return safeReturnUrl(url);
  } catch {
    return '/';
  }
}
