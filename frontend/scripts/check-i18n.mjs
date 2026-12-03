// Kiểm tra file dịch chữ tĩnh public/i18n/vi.json, en.json (docs/phase-4-frontend.md mục 3.4). Chạy trong frontend/:
//   npm run i18n:check             lỗi thì exit 1
//   npm run i18n:check -- --unused liệt kê thêm key có trong vi.json mà code chưa dùng (chỉ để tham khảo)
//
// Báo lỗi khi:
// 1. Key dùng trong code không có trong vi.json.
// 2. Key có trong vi.json mà thiếu trong en.json, hoặc en.json có key thừa.
// 3. Bản en thiếu hoặc thừa tham số {{ten}} so với bản vi; giá trị rỗng hoặc không phải chuỗi.
// 4. Key có trong html/i18n/vi.json (phase 2) mà thiếu trong frontend: sửa html/i18n/ thì sửa cả frontend/ (Q6).
//    Giá trị khác nhau giữa hai nơi chỉ cảnh báo.
//
// Key "dùng trong code": mọi chuỗi nháy đơn '...' trong src/**/*.ts|html (trừ *.spec.ts, comment) có dạng
// nhom.ten (chữ thường, số, _), với nhom là một nhóm có sẵn trong vi.json (menu, auth, error...). Cách này bắt được
// cả key trong pipe translate, title của route, toast.success('...'), bảng key trong TypeScript.
// Chỉ nháy đơn (Prettier singleQuote): nháy kép trong template là biểu thức binding (`[src]="user.avatar"`), không phải key.
// Key ghép lúc chạy không quét được: errorKey(code) thêm riêng từ kiểu ApiErrorCode (core/api/api.models.ts).
// Key ghép khác (`'admin.status.' + status`) thì viết ra đủ các key trong một bảng TypeScript để script thấy.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const I18N = join(ROOT, 'public', 'i18n');
const HTML_I18N = join(ROOT, '..', 'html', 'i18n');
const API_MODELS = join(SRC, 'app', 'core', 'api', 'api.models.ts');
const KEY_IN_STRING = /'([a-z0-9_]+(?:\.[a-z0-9_]+)+)'/g;
const PARAM = /\{\{\s*([\w.]+)\s*\}\}/g;

const showUnused = process.argv.includes('--unused');
const errors = [];
const warnings = [];
const rel = (file) => relative(ROOT, file).split(sep).join('/');

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    console.error(`Không đọc được ${rel(file)}: ${err.message}`);
    process.exit(1);
  }
}

/** { menu: { home: '...' } } → Map('menu.home' → '...') */
function flatten(obj, file, prefix = '', out = new Map()) {
  for (const [name, value] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${name}` : name;
    if (value !== null && typeof value === 'object') flatten(value, file, key, out);
    else if (typeof value !== 'string' || value.trim() === '') {
      errors.push(`${file}: "${key}" phải là chuỗi khác rỗng`);
    } else out.set(key, value);
  }
  return out;
}

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(path);
    const isSource = /\.(ts|html)$/.test(entry.name) && !entry.name.endsWith('.spec.ts');
    return isSource ? [path] : [];
  });
}

/** Thay comment bằng khoảng trắng (giữ số dòng) để ví dụ trong JSDoc không bị coi là key đang dùng */
function stripComments(content, isHtml) {
  const blank = (match) => match.replace(/[^\n]/g, ' ');
  if (isHtml) return content.replace(/<!--[\s\S]*?-->/g, blank);
  return content
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:'"`\\\w])\/\/.*$/gm, (match, before) => before + blank(match.slice(before.length)));
}

const params = (text) => [...text.matchAll(PARAM)].map((m) => m[1]).sort().join(', ');

// ---------------------------------------------------------------------------
const vi = flatten(readJson(join(I18N, 'vi.json')), 'vi.json');
const en = flatten(readJson(join(I18N, 'en.json')), 'en.json');
const groups = new Set([...vi.keys()].map((key) => key.split('.')[0]));

// 1. Key dùng trong code
const used = new Map(); // key -> 'file:dòng' đầu tiên
for (const file of listFiles(SRC)) {
  const content = stripComments(readFileSync(file, 'utf8'), file.endsWith('.html'));
  for (const match of content.matchAll(KEY_IN_STRING)) {
    const key = match[1];
    if (!groups.has(key.split('.')[0]) || used.has(key)) continue;
    used.set(key, `${rel(file)}:${content.slice(0, match.index).split('\n').length}`);
  }
}
const codes = readFileSync(API_MODELS, 'utf8').match(/type ApiErrorCode\s*=([^;]+);/)?.[1] ?? '';
for (const [, code] of codes.matchAll(/'([A-Z_]+)'/g)) {
  const key = `error.${code.toLowerCase()}`;
  if (!used.has(key)) used.set(key, `${rel(API_MODELS)} (ApiErrorCode ${code})`);
}
for (const [key, where] of used) {
  if (!vi.has(key)) errors.push(`Thiếu trong vi.json: "${key}" (${where})`);
}

// 2, 3. vi ↔ en
for (const [key, text] of vi) {
  const translated = en.get(key);
  if (translated === undefined) errors.push(`Thiếu trong en.json: "${key}"`);
  else if (params(text) !== params(translated)) {
    errors.push(`Tham số lệch ở "${key}": vi [${params(text)}], en [${params(translated)}]`);
  }
}
for (const key of en.keys()) {
  if (!vi.has(key)) errors.push(`en.json có key không có trong vi.json: "${key}"`);
}

// 4. Đồng bộ với html/i18n/ của phase 2 (bỏ qua khi không có thư mục html/, ví dụ lúc deploy)
for (const code of ['vi', 'en']) {
  const file = join(HTML_I18N, `${code}.json`);
  if (!existsSync(file)) continue;
  const phase2 = flatten(readJson(file), `html/i18n/${code}.json`);
  const ours = code === 'vi' ? vi : en;
  for (const [key, text] of phase2) {
    if (!ours.has(key)) errors.push(`Có trong html/i18n/${code}.json, thiếu trong ${code}.json: "${key}"`);
    else if (ours.get(key) !== text) warnings.push(`"${key}" (${code}) khác html/i18n/${code}.json`);
  }
}

// ---------------------------------------------------------------------------
for (const message of warnings) console.warn(`Cảnh báo: ${message}`);
if (showUnused) {
  const unused = [...vi.keys()].filter((key) => !used.has(key));
  console.log(`\nKey chưa dùng trong code (${unused.length}, chỉ để tham khảo):`);
  for (const key of unused) console.log(`  ${key}`);
}
if (errors.length) {
  console.error(`\n${errors.length} lỗi:`);
  for (const message of errors) console.error(`  ${message}`);
  process.exit(1);
}
console.log(`i18n: ${used.size} key dùng trong code, ${vi.size} key mỗi file, vi và en khớp nhau.`);
