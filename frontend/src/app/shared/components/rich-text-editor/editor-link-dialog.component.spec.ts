import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { provideTranslateService } from '@ngx-translate/core';
import {
  EditorLinkDialogComponent,
  linkHref,
  normalizeHref,
} from './editor-link-dialog.component';

describe('normalizeHref', () => {
  it('không có giao thức thì thêm https://', () => {
    expect(normalizeHref('  angular.dev/docs ')).toBe(
      'https://angular.dev/docs',
    );
  });
  it.each(['https://a.dev', 'http://a.dev', 'mailto:a@b.vn', 'javascript:x'])(
    '%s giữ nguyên',
    (value) => expect(normalizeHref(value)).toBe(value),
  );
});

describe('linkHref', () => {
  it.each([
    'https://angular.dev',
    'http://localhost:4200/posts',
    'mailto:a@b.vn',
    'angular.dev',
  ])('%s hợp lệ', (value) => {
    expect(linkHref(new FormControl(value))).toBeNull();
  });
  it.each([
    'javascript:alert(1)',
    'ftp://a.dev',
    'https://',
    'mailto:',
    'https://a.dev/có khoảng trắng',
  ])('%s sai', (value) => {
    expect(linkHref(new FormControl(value))).toEqual({ linkHref: true });
  });
  it('rỗng thì để required báo', () => {
    expect(linkHref(new FormControl(''))).toBeNull();
  });
});

describe('EditorLinkDialogComponent', () => {
  let fixture: ComponentFixture<EditorLinkDialogComponent>;
  const close = vi.fn();
  const dismiss = vi.fn();

  beforeEach(() => {
    close.mockClear();
    dismiss.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: NgbActiveModal, useValue: { close, dismiss } },
      ],
    });
    fixture = TestBed.createComponent(EditorLinkDialogComponent);
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const input = () =>
    root().querySelector<HTMLInputElement>('#editorLinkHref')!;
  const button = (key: string) =>
    [...root().querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === key,
    );

  function open(href: string): void {
    fixture.componentInstance.open(href);
    fixture.detectChanges();
  }

  function type(value: string): void {
    input().value = value;
    input().dispatchEvent(new Event('input'));
  }

  function submit(): void {
    root().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('chèn link mới: ô trống, không có nút Gỡ link', () => {
    open('');
    expect(input().value).toBe('');
    expect(button('admin.editor.link_remove')).toBeUndefined();
  });

  it('sửa link có sẵn: điền sẵn, có nút Gỡ link đóng với "remove"', () => {
    open('https://old.dev');
    expect(input().value).toBe('https://old.dev');
    button('admin.editor.link_remove')!.click();
    expect(close).toHaveBeenCalledWith('remove');
  });

  it('lưu: đóng với href đã thêm https://', () => {
    open('');
    type(' angular.dev ');
    submit();
    expect(close).toHaveBeenCalledWith({ href: 'https://angular.dev' });
  });

  it('link sai: hiện lỗi dưới ô, không đóng', () => {
    open('');
    type('javascript:alert(1)');
    submit();
    expect(close).not.toHaveBeenCalled();
    expect(input().classList).toContain('is-invalid');
    expect(root().querySelector('#editorLinkHrefError')?.textContent).toContain(
      'validation.link_href',
    );
  });

  it('bỏ trống: báo required, không đóng', () => {
    open('');
    submit();
    expect(close).not.toHaveBeenCalled();
    expect(input().classList).toContain('is-invalid');
  });

  it('Hủy: dismiss', () => {
    open('');
    button('common.cancel')!.click();
    expect(dismiss).toHaveBeenCalled();
  });
});
