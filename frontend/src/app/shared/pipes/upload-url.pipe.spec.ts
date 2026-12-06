import { UploadUrlPipe } from './upload-url.pipe';

describe('UploadUrlPipe', () => {
  const pipe = new UploadUrlPipe();

  it('thêm "/" trước đường dẫn trong uploads/', () => {
    expect(pipe.transform('uploads/images/a.webp')).toBe(
      '/uploads/images/a.webp',
    );
    expect(pipe.transform('uploads/avatars/b.webp')).toBe(
      '/uploads/avatars/b.webp',
    );
  });

  it('giữ nguyên URL đầy đủ (avatar OAuth), đường dẫn tuyệt đối, ảnh xem trước tạm', () => {
    const github = 'https://avatars.githubusercontent.com/u/1?v=4';
    expect(pipe.transform(github)).toBe(github);
    expect(pipe.transform('/uploads/images/a.webp')).toBe(
      '/uploads/images/a.webp',
    );
    expect(pipe.transform('blob:http://localhost:4200/x')).toBe(
      'blob:http://localhost:4200/x',
    );
  });

  it('null, rỗng thì trả null', () => {
    expect(pipe.transform(null)).toBeNull();
    expect(pipe.transform(undefined)).toBeNull();
    expect(pipe.transform('')).toBeNull();
  });
});
