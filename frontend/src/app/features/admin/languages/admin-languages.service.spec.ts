import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  apiOk,
  provideApiTesting,
} from '../../../core/testing/provide-api-testing';
import { AdminLanguage } from './admin-languages.models';
import { AdminLanguagesService } from './admin-languages.service';

const language: AdminLanguage = {
  id: 2,
  code: 'en',
  name: 'English',
  isDefault: false,
  isActive: true,
  postTranslationCount: 6,
};

describe('AdminLanguagesService', () => {
  let service: AdminLanguagesService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideApiTesting()] });
    service = TestBed.inject(AdminLanguagesService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('list: GET /api/v1/admin/languages, trả mảng đã bỏ vỏ response', () => {
    let result: AdminLanguage[] | undefined;
    service.list().subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/languages');
    expect(req.request.method).toBe('GET');
    req.flush(apiOk([language]));
    expect(result).toEqual([language]);
  });

  it('create: POST body { code, name, isActive }', () => {
    let result: AdminLanguage | undefined;
    service
      .create({ code: 'fr', name: 'Français', isActive: true })
      .subscribe((r) => (result = r));

    const req = backend.expectOne('/api/v1/admin/languages');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      code: 'fr',
      name: 'Français',
      isActive: true,
    });
    req.flush(apiOk({ ...language, id: 3, code: 'fr' }));
    expect(result?.code).toBe('fr');
  });

  it('update: PATCH /:id chỉ gửi name hoặc isActive, không có code', () => {
    service.update(2, { isActive: false }).subscribe();

    const req = backend.expectOne('/api/v1/admin/languages/2');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush(apiOk({ ...language, isActive: false }));
  });

  it('setDefault: PATCH /:id/default', () => {
    service.setDefault(2).subscribe();

    const req = backend.expectOne('/api/v1/admin/languages/2/default');
    expect(req.request.method).toBe('PATCH');
    req.flush(apiOk({ ...language, isDefault: true }));
  });

  it('remove: DELETE /:id, hoàn tất không có giá trị', () => {
    let done = false;
    service.remove(2).subscribe({ complete: () => (done = true) });

    const req = backend.expectOne('/api/v1/admin/languages/2');
    expect(req.request.method).toBe('DELETE');
    req.flush(apiOk(null));
    expect(done).toBe(true);
  });
});
