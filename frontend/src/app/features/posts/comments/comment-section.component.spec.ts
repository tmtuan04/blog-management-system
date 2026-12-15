import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/auth/auth.service';
import { registerAppLocales } from '../../../core/i18n/locale';
import { fakeJwt } from '../../../core/testing/jwt.testing';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { ConfirmService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { CommentSectionComponent } from './comment-section.component';
import { CommentThread, PostComment } from './comments.models';

const comment = (id: number, over: Partial<PostComment> = {}): PostComment => ({
  id,
  parentId: null,
  content: `Bình luận ${id}`,
  createdAt: '2026-12-01T08:00:00.000Z',
  author: { fullName: 'Lê Minh Cường', avatar: null, isPostAuthor: false },
  canDelete: false,
  ...over,
});

const thread = (
  id: number,
  replies: PostComment[] = [],
  over: Partial<PostComment> = {},
): CommentThread => ({ ...comment(id, over), replies });

const meta = (total: number) => ({ page: 1, limit: 50, total, totalPages: 1 });

describe('CommentSectionComponent (UC08)', () => {
  let fixture: ComponentFixture<CommentSectionComponent>;
  let backend: HttpTestingController;

  beforeAll(() => registerAppLocales());

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideApiTesting() });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear(); // setSession ghi token
  });

  function loginAsOwner(): void {
    TestBed.inject(AuthService).setSession({
      accessToken: fakeJwt(3600),
      refreshToken: 'refresh',
      user: {
        id: 2,
        fullName: 'Nguyễn Văn An',
        email: 'owner1@blog.local',
        avatar: null,
        role: 'blog_owner',
      },
    });
  }

  /** Tạo component với bản dịch `translationId`, trả danh sách `threads` */
  function open(
    threads: CommentThread[],
    count: number,
    translationId = 7,
  ): void {
    fixture = TestBed.createComponent(CommentSectionComponent);
    fixture.componentRef.setInput('translationId', translationId);
    fixture.componentRef.setInput('commentCount', count);
    fixture.detectChanges();
    respondList(translationId, threads);
  }

  function respondList(translationId: number, threads: CommentThread[]): void {
    backend
      .expectOne(
        (req) =>
          req.method === 'GET' &&
          req.url === `/api/v1/post-translations/${translationId}/comments`,
      )
      .flush(apiOk(threads, meta(threads.length)));
    fixture.detectChanges();
  }

  /** Request danh sách đang chờ, kiểm số trang */
  function expectList(page: number): TestRequest {
    const req = backend.expectOne((r) => r.method === 'GET');
    expect(req.request.params.get('page')).toBe(String(page));
    return req;
  }

  function create(count: number): void {
    fixture = TestBed.createComponent(CommentSectionComponent);
    fixture.componentRef.setInput('translationId', 7);
    fixture.componentRef.setInput('commentCount', count);
    fixture.detectChanges();
  }

  function button(text: string): HTMLButtonElement | undefined {
    return all('button').find((b) => b.textContent?.includes(text)) as
      HTMLButtonElement | undefined;
  }

  function contents(): (string | null)[] {
    return all('.comment-list > .comment > .comment__content').map(
      (node) => node.textContent,
    );
  }

  function el(selector: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(selector),
    );
  }

  function type(selector: string, value: string): void {
    const input = el(selector) as HTMLTextAreaElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(selector: string): void {
    el(selector)?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function title(): string {
    return el('#comments')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('khách: thấy "Đăng nhập để bình luận", không có form, không có nút Trả lời', () => {
    open([thread(1, [comment(2, { parentId: 1 })])], 2);

    expect(el('.comment-login a')?.getAttribute('href')).toContain('/login');
    expect(el('.comment-form')).toBeNull();
    expect(all('.comment').length).toBe(2);
    expect(all('.comment__action').length).toBe(0);
  });

  it('chưa có bình luận: trạng thái rỗng', () => {
    open([], 0);

    expect(el('.empty-state')).not.toBeNull();
    expect(el('.comment-list')).toBeNull();
  });

  it('nội dung là văn bản thuần: thẻ HTML hiện ra đúng là chữ', () => {
    open(
      [thread(1, [], { content: '<b>đậm</b><script>alert(1)</script>' })],
      1,
    );

    const content = el('.comment__content');
    expect(content?.textContent).toBe('<b>đậm</b><script>alert(1)</script>');
    expect(content?.querySelector('b, script')).toBeNull();
  });

  it('trả lời không có nút "Trả lời" (chỉ 1 cấp), huy hiệu Tác giả', () => {
    loginAsOwner();
    open(
      [
        thread(1, [
          comment(2, {
            parentId: 1,
            author: {
              fullName: 'Nguyễn Văn An',
              avatar: null,
              isPostAuthor: true,
            },
          }),
        ]),
      ],
      2,
    );

    expect(all('.comment__action').length).toBe(1); // chỉ bình luận gốc
    expect(el('.comment__replies .comment__action')).toBeNull();
    expect(el('.comment__replies .comment__badge')).not.toBeNull();
  });

  it('gửi trống: báo lỗi dưới ô, không gọi API', () => {
    loginAsOwner();
    open([], 0);

    submit('form.comment-form');

    expect(el('#commentContent')?.classList).toContain('is-invalid');
    backend.expectNone((req) => req.method === 'POST');
  });

  it('gửi bình luận: thêm lên đầu, số tăng, ô nhập xóa trắng', () => {
    loginAsOwner();
    open([thread(1)], 1);

    type('#commentContent', '  Bài hay quá  ');
    submit('form.comment-form');

    const req = backend.expectOne('/api/v1/post-translations/7/comments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ content: 'Bài hay quá' });
    req.flush(apiOk(comment(9, { content: 'Bài hay quá' })), {
      status: 201,
      statusText: 'Created',
    });
    fixture.detectChanges();

    expect(all('.comment-list > .comment')[0].textContent).toContain(
      'Bài hay quá',
    );
    expect(title()).toContain('(2)');
    expect((el('#commentContent') as HTMLTextAreaElement).value).toBe('');
  });

  it('trả lời: gửi parentId, thêm vào cuối các trả lời, số tăng', () => {
    loginAsOwner();
    open([thread(1)], 1);

    el('.comment__action')?.click();
    fixture.detectChanges();
    type('#replyContent', 'Cảm ơn bạn');
    submit('form.comment-form--reply');

    const req = backend.expectOne('/api/v1/post-translations/7/comments');
    expect(req.request.body).toEqual({ content: 'Cảm ơn bạn', parentId: 1 });
    req.flush(apiOk(comment(5, { parentId: 1, content: 'Cảm ơn bạn' })));
    fixture.detectChanges();

    expect(el('.comment__replies .comment__content')?.textContent).toBe(
      'Cảm ơn bạn',
    );
    expect(el('#replyContent')).toBeNull(); // form trả lời đã đóng
    expect(title()).toContain('(2)');
  });

  it('xóa bình luận gốc: bỏ cả trả lời, số giảm đúng, toast', async () => {
    loginAsOwner();
    vi.spyOn(TestBed.inject(ConfirmService), 'open').mockResolvedValue(true);
    open(
      [
        thread(1, [comment(2, { parentId: 1 }), comment(3, { parentId: 1 })], {
          canDelete: true,
        }),
        thread(4),
      ],
      4,
    );

    all('.comment-list > .comment')[0]
      .querySelector<HTMLButtonElement>('.dropdown-item')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(all('.comment-list > .comment').length).toBe(1);
    expect(title()).toContain('(1)');
    expect(TestBed.inject(ToastService).toasts()[0].key).toBe(
      'comment.deleted',
    );
  });

  it('hủy hộp xác nhận: không xóa gì', async () => {
    loginAsOwner();
    vi.spyOn(TestBed.inject(ConfirmService), 'open').mockResolvedValue(false);
    open([thread(1, [], { canDelete: true })], 1);

    el('.dropdown-item')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(all('.comment-list > .comment').length).toBe(1);
    expect(title()).toContain('(1)');
  });

  it('đổi bản dịch (đổi ngôn ngữ): tải lại theo translationId mới', () => {
    open([thread(1)], 1, 7);

    fixture.componentRef.setInput('translationId', 8);
    fixture.componentRef.setInput('commentCount', 0);
    fixture.detectChanges();
    respondList(8, []);

    expect(el('.empty-state')).not.toBeNull();
    expect(title()).toContain('(0)');
  });

  it('còn trang sau: "Xem thêm" nối vào cuối, bỏ bình luận trùng, hết thì ẩn nút', () => {
    create(3);
    expectList(1).flush(
      apiOk([thread(3), thread(2)], { ...meta(3), totalPages: 2 }),
    );
    fixture.detectChanges();

    button('comment.load_more')?.click();
    expectList(2).flush(
      apiOk([thread(2), thread(1)], { ...meta(3), page: 2, totalPages: 2 }),
    );
    fixture.detectChanges();

    expect(contents()).toEqual(['Bình luận 3', 'Bình luận 2', 'Bình luận 1']);
    expect(button('comment.load_more')).toBeUndefined();
  });

  it('xóa bình luận gốc rồi "Xem thêm": tải lại trang cuối đã có để không sót', async () => {
    loginAsOwner();
    vi.spyOn(TestBed.inject(ConfirmService), 'open').mockResolvedValue(true);
    create(3);
    expectList(1).flush(
      apiOk([thread(3, [], { canDelete: true }), thread(2)], {
        ...meta(3),
        totalPages: 2,
      }),
    );
    fixture.detectChanges();

    el('.dropdown-item')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    button('comment.load_more')?.click();
    expectList(1).flush(apiOk([thread(2), thread(1)], meta(2)));
    fixture.detectChanges();

    expect(contents()).toEqual(['Bình luận 2', 'Bình luận 1']);
  });

  it('tải lỗi: khóa nút gửi, có nút Thử lại', () => {
    loginAsOwner();
    create(1);
    const send = el('form.comment-form button') as HTMLButtonElement;
    expect(send.disabled).toBe(true); // đang tải
    expectList(1).flush(apiFail('INTERNAL_ERROR'), {
      status: 500,
      statusText: 'Error',
    });
    fixture.detectChanges();

    expect(send.disabled).toBe(true);
    expect(el('.empty-state')).toBeNull();
    type('#commentContent', 'Xin chào');
    submit('form.comment-form');
    backend.expectNone((req) => req.method === 'POST');

    button('common.retry')?.click();
    fixture.detectChanges();
    respondList(7, [thread(1)]);
    expect(contents()).toEqual(['Bình luận 1']);
    expect(send.disabled).toBe(false);
  });

  it('bấm lại "Trả lời" khi form đang mở: giữ nội dung đang gõ', () => {
    loginAsOwner();
    open([thread(1)], 1);

    el('.comment__action')?.click();
    fixture.detectChanges();
    type('#replyContent', 'Đang gõ dở');
    el('.comment__action')?.click();
    fixture.detectChanges();

    expect((el('#replyContent') as HTMLTextAreaElement).value).toBe(
      'Đang gõ dở',
    );
  });

  it('đang gửi trả lời: không mở được form khác, lỗi thì giữ nội dung', () => {
    loginAsOwner();
    open([thread(2), thread(1)], 2);

    el('.comment__action')?.click();
    fixture.detectChanges();
    type('#replyContent', 'Cảm ơn bạn');
    submit('form.comment-form--reply');
    expect(
      all('.comment__action').every((b) => (b as HTMLButtonElement).disabled),
    ).toBe(true);

    backend
      .expectOne((req) => req.method === 'POST')
      .flush(apiFail('TOO_MANY_REQUESTS'), {
        status: 429,
        statusText: 'Too Many Requests',
      });
    fixture.detectChanges();

    expect((el('#replyContent') as HTMLTextAreaElement).value).toBe(
      'Cảm ơn bạn',
    );
    expect(TestBed.inject(ToastService).toasts()[0].key).toBe(
      'error.too_many_requests',
    );
  });

  it('có thẻ HTML (400): lỗi dưới ô bằng key dịch, không hiện câu của backend', () => {
    loginAsOwner();
    open([], 0);
    type('#commentContent', '<b>x</b>');
    submit('form.comment-form');
    backend
      .expectOne((req) => req.method === 'POST')
      .flush(
        apiFail('VALIDATION_ERROR', undefined, [
          { field: 'content', message: 'câu của backend' },
        ]),
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    expect(el('#commentContentError')?.textContent).toContain(
      'validation.comment_html',
    );
  });

  it('xóa một trả lời đã bị xóa ở nơi khác (404): bỏ khỏi danh sách, số giảm 1', async () => {
    loginAsOwner();
    open([thread(1, [comment(2, { parentId: 1, canDelete: true })])], 2);

    el('.comment__replies .dropdown-item')?.click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('.modal .btn-danger')?.click();
    backend
      .expectOne('/api/v1/comments/2')
      .flush(apiFail('NOT_FOUND'), { status: 404, statusText: 'Not Found' });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(all('.comment').length).toBe(1);
    });

    expect(title()).toContain('(1)');
  });

  it('đăng nhập khi đang mở bài (tab khác): tải lại để có canDelete', () => {
    open([thread(1)], 1);
    expect(el('.dropdown-item')).toBeNull();

    loginAsOwner();
    fixture.detectChanges();
    respondList(7, [thread(1, [], { canDelete: true })]);

    expect(el('.dropdown-item')).not.toBeNull();
  });
});
