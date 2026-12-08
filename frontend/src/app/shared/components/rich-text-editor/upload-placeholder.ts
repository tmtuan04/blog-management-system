import { Editor, Extension } from '@tiptap/core';
import { EditorState, Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const uploadKey = new PluginKey<DecorationSet>('uploadPlaceholder');

type UploadMeta =
  { add: { id: number; pos: number; dom: HTMLElement } } | { remove: number };

/**
 * Khối "Đang tải ảnh lên" (`.editor__upload` của phase 2) đặt đúng chỗ ảnh sẽ chèn.
 * Là decoration, không phải nội dung: không vào HTML của form; vị trí tự dời khi người viết gõ tiếp
 * hoặc xóa chữ phía trước trong lúc chờ upload.
 */
export const UploadPlaceholder = Extension.create({
  name: 'uploadPlaceholder',

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: uploadKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            let next = set.map(tr.mapping, tr.doc);
            const meta = tr.getMeta(uploadKey) as UploadMeta | undefined;
            if (meta && 'add' in meta) {
              const { id, pos, dom } = meta.add;
              next = next.add(tr.doc, [
                Decoration.widget(pos, dom, { id, side: -1 }),
              ]);
            } else if (meta && 'remove' in meta) {
              next = next.remove(
                next.find(
                  undefined,
                  undefined,
                  (spec) => spec['id'] === meta.remove,
                ),
              );
            }
            return next;
          },
        },
        props: {
          decorations: (state) => uploadKey.getState(state),
        },
      }),
    ];
  },
});

export interface UploadPlaceholderDom {
  readonly dom: HTMLElement;
  /** Cập nhật phần trăm trên chữ và thanh tiến độ */
  setPercent(percent: number): void;
}

/**
 * Dựng markup `.editor__upload` của `html/admin/post-create.html` (trạng thái uploading).
 * Decoration của ProseMirror cần thẻ DOM thật, không dùng được template Angular.
 */
export function createUploadPlaceholderDom(
  document: Document,
  labels: { uploading: string; progress: string },
): UploadPlaceholderDom {
  const element = (tag: string, className = '') => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  };
  const dom = element('div', 'editor__upload');
  dom.setAttribute('contenteditable', 'false');
  const spinner = element('span', 'spinner-border spinner-border-sm');
  spinner.setAttribute('aria-hidden', 'true');
  const status = element('span');
  status.setAttribute('role', 'status');
  const progress = element('div', 'progress');
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', labels.progress);
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  const bar = element('div', 'progress-bar');
  progress.append(bar);
  dom.append(spinner, status, progress);

  const setPercent = (percent: number) => {
    status.textContent = `${labels.uploading} ${percent}%`;
    progress.setAttribute('aria-valuenow', String(percent));
    bar.style.width = `${percent}%`;
  };
  setPercent(0);
  return { dom, setPercent };
}

/** Đặt khối chờ tại vị trí con trỏ */
export function addUploadPlaceholder(
  editor: Editor,
  id: number,
  dom: HTMLElement,
): void {
  const { state } = editor;
  const meta: UploadMeta = { add: { id, pos: state.selection.from, dom } };
  editor.view.dispatch(state.tr.setMeta(uploadKey, meta));
}

/** Vị trí hiện tại của khối chờ, `null` nếu đã bị gỡ */
export function findUploadPlaceholder(
  state: EditorState,
  id: number,
): number | null {
  const found = uploadKey
    .getState(state)
    ?.find(undefined, undefined, (spec) => spec['id'] === id);
  return found?.length ? found[0].from : null;
}

export function removeUploadPlaceholder(editor: Editor, id: number): void {
  if (editor.isDestroyed) return;
  const meta: UploadMeta = { remove: id };
  editor.view.dispatch(editor.state.tr.setMeta(uploadKey, meta));
}
