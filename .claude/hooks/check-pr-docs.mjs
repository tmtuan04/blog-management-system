// PreToolUse hook: trước `gh pr create`, kiểm tra nhánh đã cập nhật CHANGELOG và trạng thái việc
// trong tài liệu phase chưa (.claude/rules/git-workflow.md). Thiếu thì hỏi lại người dùng, không chặn hẳn
// (PR sửa lỗi nhỏ có thể không thuộc việc nào trong bảng).
import { execFileSync } from 'node:child_process';

const STATUS_DOCS = [
  { dir: 'backend/', doc: 'docs/phase-3-backend.md', section: 'mục 8' },
  { dir: 'frontend/', doc: 'docs/phase-4-frontend.md', section: 'mục 8.3' },
];

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
const input = JSON.parse(raw || '{}');
const command = input.tool_input?.command ?? '';
if (!/\bgh\s+pr\s+create\b/.test(command)) process.exit(0);

const cwd = input.cwd || process.cwd();
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

let files;
try {
  const base = ['origin/dev', 'dev'].find((ref) => {
    try {
      git('rev-parse', '--verify', '--quiet', ref);
      return true;
    } catch {
      return false;
    }
  });
  if (!base) process.exit(0);
  files = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
} catch {
  process.exit(0);
}
if (files.length === 0) process.exit(0);

const missing = [];
if (!files.includes('CHANGELOG.md')) {
  missing.push('CHANGELOG.md mục [Unreleased] chưa có dòng nào cho nhánh này');
}
for (const { dir, doc, section } of STATUS_DOCS) {
  if (files.some((f) => f.startsWith(dir)) && !files.includes(doc)) {
    missing.push(`nhánh sửa ${dir} nhưng chưa cập nhật trạng thái việc trong ${doc} ${section}`);
  }
}
if (missing.length === 0) process.exit(0);

console.log(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason:
        `Thiếu cập nhật tài liệu: ${missing.join('; ')}. ` +
        'Nếu PR không thuộc việc nào trong bảng (ví dụ sửa lỗi nhỏ) thì cho phép; nếu không, từ chối để Claude bổ sung trước.',
    },
  }),
);
