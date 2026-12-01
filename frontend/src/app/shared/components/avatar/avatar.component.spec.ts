import { TestBed } from '@angular/core/testing';
import { AvatarComponent, initialsOf } from './avatar.component';

describe('initialsOf', () => {
  it('lấy chữ đầu của từ đầu và từ cuối, viết hoa', () => {
    expect(initialsOf('Lê Minh Cường')).toBe('LC');
    expect(initialsOf('Super Admin')).toBe('SA');
    expect(initialsOf('  đặng   thu  ')).toBe('ĐT');
  });

  it('một từ thì một chữ, rỗng thì rỗng', () => {
    expect(initialsOf('An')).toBe('A');
    expect(initialsOf('   ')).toBe('');
  });
});

describe('AvatarComponent', () => {
  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(AvatarComponent);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  it('có ảnh: <img class="avatar"> qua uploadUrl, alt là họ tên', () => {
    const fixture = render({
      name: 'Nguyễn Văn An',
      src: 'uploads/avatars/a.webp',
      size: 'lg',
    });
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('/uploads/avatars/a.webp');
    expect(img.alt).toBe('Nguyễn Văn An');
    expect(img.classList).toContain('avatar--lg');
  });

  it('decorative: alt rỗng', () => {
    const fixture = render({
      name: 'Nguyễn Văn An',
      src: 'uploads/avatars/a.webp',
      decorative: true,
    });
    expect(fixture.nativeElement.querySelector('img').alt).toBe('');
  });

  it('chưa có ảnh: chữ cái đầu, aria-hidden', () => {
    const fixture = render({ name: 'Super Admin', src: null });
    const span = fixture.nativeElement.querySelector(
      '.avatar--initials',
    ) as HTMLElement;
    expect(span.textContent?.trim()).toBe('SA');
    expect(span.getAttribute('aria-hidden')).toBe('true');
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
  });

  it('ảnh tải lỗi thì về chữ cái đầu', () => {
    const fixture = render({
      name: 'Super Admin',
      src: 'https://example.com/gone.png',
    });
    fixture.nativeElement
      .querySelector('img')
      .dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('.avatar--initials').textContent,
    ).toContain('SA');
  });
});
