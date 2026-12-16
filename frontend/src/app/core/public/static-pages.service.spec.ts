import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  apiFail,
  apiOk,
  provideApiTesting,
} from '../testing/provide-api-testing';
import { StaticPagesService } from './static-pages.service';

describe('StaticPagesService', () => {
  let service: StaticPagesService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(StaticPagesService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const keys = () => service.footerLinks().map((link) => link.key);

  it('chỉ có link của trang đang hiển thị, theo thứ tự footer', () => {
    expect(keys()).toEqual([]);
    service.refresh().subscribe();
    backend
      .expectOne('/api/v1/pages')
      .flush(apiOk([{ key: 'privacy' }, { key: 'about' }]));

    expect(keys()).toEqual(['about', 'privacy']);
    expect(service.showAbout()).toBe(true);
  });

  it('trang Giới thiệu bị ẩn: menu không có link', () => {
    service.refresh().subscribe();
    backend.expectOne('/api/v1/pages').flush(apiOk([{ key: 'contact' }]));
    expect(service.showAbout()).toBe(false);
  });

  it('tải lại bị lỗi: giữ kết quả cũ', () => {
    service.refresh().subscribe();
    backend.expectOne('/api/v1/pages').flush(apiOk([{ key: 'about' }]));
    service.refresh().subscribe();
    backend
      .expectOne('/api/v1/pages')
      .flush(apiFail('INTERNAL_ERROR'), { status: 500, statusText: 'Error' });
    expect(keys()).toEqual(['about']);
  });
});
