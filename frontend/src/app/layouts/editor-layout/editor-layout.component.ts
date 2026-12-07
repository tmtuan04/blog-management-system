import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageSwitcherComponent } from '../../shared/components/language-switcher/language-switcher.component';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { UserMenuComponent } from '../user-menu/user-menu.component';

/**
 * Layout màn soạn bài `/admin/posts/new`, `/admin/posts/:id/edit` (docs/phase-4-frontend.md mục 3.6, 4.3).
 * Chuyển từ thanh trên của `html/admin/post-create.html`: tối giản, không có sidebar admin.
 *
 * Khác 3 layout còn lại: không gắn trên route mà màn soạn bài bọc nội dung của mình trong layout này,
 * vì trạng thái bài và nút "Xem trước", "Lưu" trên thanh trên thuộc về form của màn đó.
 *
 * @example
 * <app-editor-layout>
 *   <span class="editor-topbar__status" editorStatus>{{ 'post.status.draft' | translate }}</span>
 *   <button type="button" class="btn btn-outline-secondary btn-sm" editorActions (click)="preview()">...</button>
 *   <button type="submit" form="postForm" class="btn btn-primary btn-sm" editorActions>...</button>
 *
 *   <h1 class="visually-hidden">...</h1>
 *   <form id="postForm">...</form>
 * </app-editor-layout>
 */
@Component({
  selector: 'app-editor-layout',
  imports: [
    RouterLink,
    TranslatePipe,
    LanguageSwitcherComponent,
    ThemeToggleComponent,
    UserMenuComponent,
  ],
  template: `
    <header class="editor-topbar">
      <a
        class="icon-btn"
        routerLink="/admin/posts"
        [attr.aria-label]="'admin.post_form.back' | translate"
      >
        <i class="bi bi-arrow-left" aria-hidden="true"></i>
      </a>
      <a class="brand d-none d-sm-inline" routerLink="/">{{
        'common.site_name' | translate
      }}</a>
      <ng-content select="[editorStatus]" />

      <div class="editor-topbar__actions">
        <app-language-switcher />
        <app-theme-toggle />
        <ng-content select="[editorActions]" />
        <app-user-menu variant="editor" />
      </div>
    </header>

    <main class="editor-page">
      <ng-content />
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditorLayoutComponent {}
