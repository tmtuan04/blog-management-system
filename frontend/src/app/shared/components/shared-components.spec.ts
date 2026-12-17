import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { NgbConfig, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Subject } from 'rxjs';
import { registerAppLocales } from '../../core/i18n/locale';
import { PageMeta } from '../../core/api';
import { PostCard } from '../../core/models/post-card.model';
import { ConfirmService } from './confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from './empty-state/empty-state.component';
import {
  PaginationComponent,
  pageItems,
} from './pagination/pagination.component';
import {
  PostCardComponent,
  PostCardVariant,
} from './post-card/post-card.component';
import { SubmitButtonComponent } from './submit-button/submit-button.component';

const POST: PostCard = {
  slug: 'huong-dan-angular',
  title: 'Hướng dẫn Angular',
  excerpt: 'Tóm tắt',
  thumbnail: 'uploads/images/a.webp',
  category: { name: 'Lập trình', slug: 'lap-trinh' },
  author: { fullName: 'Nguyễn Văn An', avatar: null },
  publishedAt: '2026-10-12T03:00:00.000Z',
  viewCount: 120,
  readingMinutes: 3,
};

describe('pageItems', () => {
  it('ít trang thì hiện hết', () => {
    expect(pageItems(1, 3)).toEqual([1, 2, 3]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('nhiều trang: luôn 7 ô, đầu, cuối, hiện tại ±1', () => {
    expect(pageItems(1, 10)).toEqual([1, 2, 3, 4, 5, 'gap', 10]);
    expect(pageItems(4, 10)).toEqual([1, 2, 3, 4, 5, 'gap', 10]);
    expect(pageItems(5, 10)).toEqual([1, 'gap', 4, 5, 6, 'gap', 10]);
    expect(pageItems(7, 10)).toEqual([1, 'gap', 6, 7, 8, 9, 10]);
    expect(pageItems(10, 10)).toEqual([1, 'gap', 6, 7, 8, 9, 10]);
  });
});

@Component({
  imports: [PaginationComponent],
  template: `<app-pagination
    [meta]="meta()"
    (pageChange)="changed = $event"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class PaginationHostComponent {
  readonly meta = signal<PageMeta | null>({
    page: 2,
    limit: 10,
    total: 24,
    totalPages: 3,
  });
  changed = 0;
}

describe('PaginationComponent', () => {
  async function render(url = '/list?status=draft&page=2') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'list', component: PaginationHostComponent }]),
        provideTranslateService(),
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    const host = harness.routeDebugElement!
      .componentInstance as PaginationHostComponent;
    const el = harness.routeNativeElement!;
    return { harness, host, el };
  }

  it('"Hiển thị 11–20 / 24", trang hiện tại có aria-current, link giữ bộ lọc khác', async () => {
    const { el } = await render();
    expect(
      el.querySelector('.pagination-bar p')!.textContent!.replace(/\s+/g, ' '),
    ).toContain('11–20 / 24');
    expect(
      el.querySelector('.page-item.active')!.getAttribute('aria-current'),
    ).toBe('page');
    const hrefs = Array.from(el.querySelectorAll('a.page-link')).map((a) =>
      a.getAttribute('href'),
    );
    // Trước (trang 1: bỏ page), 1, 3, Sau
    expect(hrefs).toEqual([
      '/list?status=draft',
      '/list?status=draft',
      '/list?status=draft&page=3',
      '/list?status=draft&page=3',
    ]);
  });

  it('bấm số trang: đổi ?page= và báo pageChange', async () => {
    const { harness, host, el } = await render();
    el.querySelectorAll<HTMLAnchorElement>('a.page-link')[2].click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/list?status=draft&page=3');
    expect(host.changed).toBe(3);
  });

  it('trang cuối: nút "Sau" không bấm được; một trang hoặc chưa có meta thì ẩn', async () => {
    const { harness, host, el } = await render();
    host.meta.set({ page: 3, limit: 10, total: 24, totalPages: 3 });
    harness.detectChanges();
    expect(el.querySelector('.page-item:last-child')!.classList).toContain(
      'disabled',
    );
    expect(el.querySelector('.page-item:last-child a')).toBeNull();
    expect(el.querySelector('.pagination-bar p')!.textContent).toContain(
      '21–24 / 24',
    );

    host.meta.set({ page: 1, limit: 10, total: 4, totalPages: 1 });
    harness.detectChanges();
    expect(el.querySelector('.pagination-bar')).toBeNull();
    host.meta.set(null);
    harness.detectChanges();
    expect(el.querySelector('.pagination-bar')).toBeNull();
  });
});

describe('PostCardComponent', () => {
  beforeAll(() => registerAppLocales());

  function render(post: PostCard, variant: PostCardVariant = 'default') {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideTranslateService()],
    });
    const fixture = TestBed.createComponent(PostCardComponent);
    fixture.componentRef.setInput('post', post);
    fixture.componentRef.setInput('variant', variant);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('default: tác giả · danh mục, h2, tóm tắt, ngày, lượt xem, ảnh qua uploadUrl', () => {
    const el = render(POST);
    expect(
      el.querySelector('h2.post-card__title a')!.getAttribute('href'),
    ).toBe('/posts/huong-dan-angular');
    expect(el.querySelector('.post-card__category')!.getAttribute('href')).toBe(
      '/categories/lap-trinh',
    );
    expect(el.querySelector('.post-card__excerpt')!.textContent).toBe(
      'Tóm tắt',
    );
    expect(el.querySelector('time')!.getAttribute('datetime')).toBe(
      POST.publishedAt,
    );
    expect(el.querySelector('.post-card__meta')!.textContent).toContain('120');
    expect(el.querySelector('.post-card__thumb img')!.getAttribute('src')).toBe(
      '/uploads/images/a.webp',
    );
    expect(el.querySelector('.avatar--initials')!.textContent).toBe('NA');
  });

  it('không ảnh, không tóm tắt, không danh mục: bỏ hẳn các khối đó', () => {
    const el = render({
      ...POST,
      thumbnail: null,
      excerpt: null,
      category: null,
    });
    expect(el.querySelector('.post-card__thumb')).toBeNull();
    expect(el.querySelector('.post-card__excerpt')).toBeNull();
    expect(el.querySelector('.post-card__category')).toBeNull();
  });

  it('compact: h3, có ảnh, không tóm tắt, ngày, danh mục', () => {
    const el = render(POST, 'compact');
    expect(
      el.querySelector('.post-card--compact h3.post-card__title'),
    ).not.toBeNull();
    expect(el.querySelector('.post-card__thumb img')).not.toBeNull();
    for (const sel of ['.post-card__excerpt', 'time', '.post-card__category']) {
      expect(el.querySelector(sel)).toBeNull();
    }
  });

  it('grid: h3, có tóm tắt và ảnh, không danh mục', () => {
    const el = render(POST, 'grid');
    expect(
      el.querySelector('.post-card--grid h3.text-card-title'),
    ).not.toBeNull();
    expect(el.querySelector('.post-card__thumb')).not.toBeNull();
    expect(el.querySelector('.post-card__category')).toBeNull();
  });
});

@Component({
  imports: [SubmitButtonComponent, EmptyStateComponent],
  template: `
    <button
      type="submit"
      class="btn btn-primary"
      appSubmitButton
      [loading]="loading()"
      loadingText="auth.logging_in"
    >
      Đăng nhập
    </button>
    <app-empty-state icon="bi-translate" title="post.empty_language_title"
      ><a href="/">nút</a></app-empty-state
    >
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MiscHostComponent {
  readonly loading = signal(false);
}

describe('submit-button, empty-state', () => {
  it('submit-button: đang gửi thì khóa nút, spinner + chữ loading; xong thì trả nội dung cũ', () => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(MiscHostComponent);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    )!;
    expect(button.disabled).toBe(false);
    expect(button.className).toBe('btn btn-primary');

    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.querySelector('.spinner-border')).not.toBeNull();
    expect(button.textContent).toContain('auth.logging_in');

    fixture.componentInstance.loading.set(false);
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
    expect(button.textContent!.trim()).toBe('Đăng nhập');
  });

  it('empty-state: icon, tiêu đề, nội dung chiếu vào', () => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(MiscHostComponent);
    fixture.detectChanges();
    const el = (fixture.nativeElement as HTMLElement).querySelector(
      '.empty-state',
    )!;
    expect(el.querySelector('i')!.className).toContain('bi-translate');
    expect(el.querySelector('i')!.className).toContain('empty-state__icon');
    expect(el.querySelector('.empty-state__title')!.textContent).toContain(
      'post.empty_language_title',
    );
    expect(el.querySelector('.empty-state__text')).toBeNull();
    expect(el.querySelector('a')!.textContent).toBe('nút');
  });
});

describe('ConfirmService', () => {
  let confirm: ConfirmService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    // Không chờ hiệu ứng mở/đóng: modal phải gỡ khỏi DOM trước khi TestBed dọn trang
    TestBed.inject(NgbConfig).animation = false;
    confirm = TestBed.inject(ConfirmService);
  });

  afterEach(() => TestBed.inject(NgbModal).dismissAll());

  const modal = () =>
    document.querySelector('ngb-modal-window') as HTMLElement | null;
  const buttons = () =>
    Array.from(
      modal()!.querySelectorAll<HTMLButtonElement>('.modal-footer button'),
    );
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  /** Chờ NgbModal gắn modal vào body */
  async function shown(): Promise<void> {
    await settle();
    TestBed.tick();
  }

  it('hiện tiêu đề, tên đối tượng, câu cảnh báo; bấm xác nhận → true', async () => {
    const result = confirm.open({
      title: 'admin.posts.delete_title',
      message: 'admin.posts.delete_warning',
      subject: 'Hướng dẫn Angular',
    });
    await shown();
    expect(
      modal()!.querySelector('#confirmDialogTitle')!.textContent,
    ).toContain('admin.posts.delete_title');
    expect(modal()!.querySelector('.fw-semibold')!.textContent).toBe(
      'Hướng dẫn Angular',
    );
    expect(buttons()[1].className).toContain('btn-danger');
    buttons()[1].click();
    expect(await result).toBe(true);
  });

  it('bấm Hủy → false', async () => {
    const result = confirm.open({ title: 't' });
    await shown();
    buttons()[0].click();
    expect(await result).toBe(false);
  });

  it('có action: giữ mở, nút loading đến khi xong; lỗi 409 hiện trong hộp, nút bấm lại được', async () => {
    const action = new Subject<void>();
    let calls = 0;
    const result = confirm.open({
      title: 'admin.categories.delete_title',
      // Dạng hàm: gọi lúc bấm xác nhận
      action: () => {
        calls++;
        return action;
      },
    });
    await shown();

    buttons()[1].click();
    TestBed.tick();
    expect(calls).toBe(1);
    expect(buttons()[1].disabled).toBe(true);
    expect(buttons()[0].disabled).toBe(true);
    expect(buttons()[1].textContent).toContain('common.deleting');

    action.error({
      status: 409,
      code: 'CATEGORY_IN_USE',
      message: 'x',
      errors: [],
    });
    TestBed.tick();
    expect(modal()).not.toBeNull();
    expect(modal()!.querySelector('.alert-inline')!.textContent).toContain(
      'error.category_in_use',
    );
    expect(buttons()[1].disabled).toBe(false);

    buttons()[0].click();
    expect(await result).toBe(false);
  });

  it('action thành công → đóng, true', async () => {
    const action = new Subject<void>();
    const result = confirm.open({ title: 't', action });
    await shown();
    buttons()[1].click();
    TestBed.tick();
    expect(modal()).not.toBeNull();
    action.complete();
    expect(await result).toBe(true);
  });
});
