// Kiểm spec, plan và repo nộp của lab Session 08 theo tài liệu và bằng chứng trên repo (commit, tệp,
// nhật ký), không theo câu chữ agent viết.
//
//   node check.mjs spec <tệp spec>                    kiểm một spec (dùng khi duyệt, trước khi commit)
//   node check.mjs plan <tệp plan> [tệp spec]         kiểm một plan (có tệp spec thì đo thêm độ phủ)
//   node check.mjs todo-api                           kiểm repo lab (phần Bắt buộc)
//   node check.mjs compare-plans todo-api             in bảng so sánh plan tự viết và plan của agent (Nâng cao)
//   node check.mjs advanced todo-api                  kiểm phần Nâng cao
//   node check.mjs critique ai-critique/todo-sort     kiểm repo bài phản biện
//
// Đứng trong thư mục chứa check.mjs (thư mục starter, ai-critique nằm cạnh nó). Không sửa tệp này.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BASE_TITLE = 'Điểm xuất phát: todo-api có AGENTS.md';
// Tệp của mã và dữ liệu: lab này chỉ làm spec và plan, không được đổi.
const UNCHANGED_PATHS = /^(src|test|data|scripts|tools)\/|^(package\.json|AGENTS\.md|docs\/api\.md|\.gitignore)$/;
const SPEC_DIR = 'docs/specs/';
const PLAN_DIR = 'docs/plans/';

// ---------- git ----------
export function git(repo, args) {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024,
  });
}
export function isRepo(repo) {
  try {
    return fs.existsSync(path.join(repo, '.git')) && git(repo, ['rev-parse', '--is-inside-work-tree']).trim() === 'true';
  } catch { return false; }
}
export function listCommits(repo) {
  const out = git(repo, ['log', '--first-parent', '--reverse', '--format=%H%x1f%s']).trim();
  if (!out) return [];
  return out.split('\n').map(d => { const [sha, title] = d.split('\x1f'); return { sha, title: (title || '').normalize('NFC') }; });
}
export const listFiles = (repo, sha) => git(repo, ['ls-tree', '-r', '--name-only', sha]).split('\n').filter(Boolean).map(t => t.normalize('NFC'));
export function readFileAtCommit(repo, sha, file) {
  try { return git(repo, ['show', `${sha}:${file}`]).normalize('NFC'); } catch { return null; }
}
export const changedFiles = (repo, a, b) => git(repo, ['diff', '--name-only', a, b]).split('\n').filter(Boolean).map(t => t.normalize('NFC'));
export const addedFiles = (repo, a, b) => git(repo, ['diff', '--name-only', '--diff-filter=A', a, b]).split('\n').filter(Boolean).map(t => t.normalize('NFC'));

// ---------- chữ ----------
export const stripDiacritics = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/\s+/g, ' ').trim();
const normalizeText = s => (s || '').replace(/\r\n/g, '\n').normalize('NFC');
const isFilled = o => o !== undefined && o !== null && o.replace(/\.\.\./g, '').replace(/[|\s-]/g, '') !== '';
const firstNumber = o => { const m = /\d+/.exec(o || ''); return m ? Number(m[0]) : null; };
const hasCommand = o => /`[^`]+`/.test(o || '');

// Cắt Markdown theo tiêu đề: [{ muc, ten, dong }] (dòng ngoài khối mã).
export function splitSections(md) {
  const out = [];
  let currentSection = { section: 0, name: '', line: [] };
  let inCode = false;
  for (const line of normalizeText(md).split('\n')) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    const h = !inCode && /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) { out.push(currentSection); currentSection = { section: h[1].length, name: h[2].trim(), line: [] }; continue; }
    currentSection.line.push(line);
  }
  out.push(currentSection);
  return out;
}
// Nội dung của mục đầu tiên có tên khớp re, gồm cả các mục con.
function sectionContent(md, re) {
  const list = splitSections(md);
  const i = list.findIndex(m => m.section > 0 && re.test(m.name));
  if (i === -1) return null;
  const line = [...list[i].line];
  for (let j = i + 1; j < list.length && list[j].section > list[i].section; j++) line.push(`${'#'.repeat(list[j].section)} ${list[j].name}`, ...list[j].line);
  return line;
}
// Các mục danh sách (đánh số, gạch đầu dòng) hoặc hàng bảng; dòng thụt vào nối vào mục trước.
function extractItems(line) {
  const y = [];
  let inCode = false;
  for (const d of line || []) {
    if (/^\s*```/.test(d)) { inCode = !inCode; if (y.length) y[y.length - 1] += `\n${d}`; continue; }
    if (inCode) { if (y.length) y[y.length - 1] += `\n${d}`; continue; }
    if (/^ {0,1}(\d+[.)]|[-*+])\s+\S/.test(d)) y.push(d.trim());
    else if (/^\s*\|/.test(d)) {
      if (/^\s*\|?\s*:?-{3,}/.test(d)) { y.pop(); continue; } // dòng kẻ: bỏ luôn hàng tiêu đề vừa thêm
      y.push(d.trim());
    } else if (/^\s+\S/.test(d) && y.length) y[y.length - 1] += `\n${d.trim()}`;
  }
  return y.filter(x => isFilled(x.replace(/^(\d+[.)]|[-*+])\s+/, '')));
}

// ---------- spec ----------
// Truy vấn trong một tiêu chí: mọi "/tasks?..." (trong ngoặc kép, hoặc liền đến dấu cách, backtick).
export function extractQueries(text) {
  const out = [];
  for (const m of text.matchAll(/"(\/[a-z-]+(?:\/[^"?\s]*)?\?[^"]*)"|(?:^|[\s`(])(\/[a-z-]+(?:\/[^?\s`]*)?\?[^\s`"')]*)/g)) {
    const s = m[1] || m[2];
    const q = s.slice(s.indexOf('?') + 1);
    try { out.push({ requestPath: s, params: [...new URLSearchParams(q.replace(/\+/g, '%2B'))] }); } catch { /* bỏ qua */ }
  }
  return out;
}
const EDGE_KINDS = [
  ['hoa-thuong', 'chữ hoa, chữ thường'],
  ['khong-dau', 'gõ không dấu'],
  ['khoang-trang', 'khoảng trắng thừa'],
  ['tham-so-rong', 'tham số rỗng'],
  ['tham-so-la', 'tham số lạ (không hỗ trợ)'],
  ['ket-hop', 'kết hợp nhiều bộ lọc'],
  ['khong-ket-qua', 'không có kết quả'],
];
const mentionsError = t => /\b4\d\d\b|INVALID_|mã lỗi|báo lỗi|\blỗi\b/i.test(t);
const RESULT_PATTERN = /\b(HTTP\s*)?[1-5]\d\d\b|`\[\]`|\[\]|mã thoát|#\d|mảng rỗng|0 lỗi|qua hết|\bpass\b|không in gì|không đổi|INVALID_[A-Z]+/i;
// Kết quả cụ thể: đúng các việc (#n), mảng rỗng, mã lỗi hay kết quả lệnh; "các việc xếp theo tên" chưa đủ.
const CONCRETE = /#\d|mảng rỗng|đủ \d+ việc|việc:? (số )?\d|`\[\]`|\s\[\]|INVALID_[A-Z]+|mã lỗi|0 lỗi|qua hết|\bpass\b|không in gì|không đổi|mã thoát/i;
const COMMAND = /`[^`]*(node |npm |curl |GET |POST |PATCH |\/tasks)[^`]*`/;

export function analyzeSpec(md, taskTitles = []) {
  const story = sectionContent(md, /user story|câu chuyện người dùng/i);
  const criteriaSection = sectionContent(md, /tiêu chí chấp nhận|acceptance criteria/i);
  const outOfScope = sectionContent(md, /ngoài phạm vi|out of scope|non-goals|không làm/i);
  const criteria = extractItems(criteriaSection).map(text => {
    const queries = extractQueries(text);
    const remainder = text.replace(COMMAND, ' ');
    return { text, queries, checkable: COMMAND.test(text) && RESULT_PATTERN.test(remainder) && CONCRETE.test(remainder) };
  });
  const plainTitles = taskTitles.map(stripDiacritics);
  const lowerTitles = taskTitles.map(t => t.toLowerCase());
  // Tên tham số dùng ở ít nhất hai tiêu chí: coi là tham số của tính năng.
  const demTen = new Map();
  for (const t of criteria) for (const n of new Set(t.queries.flatMap(v => v.params.map(([k]) => k)))) demTen.set(n, (demTen.get(n) || 0) + 1);
  const kind = new Map(EDGE_KINDS.map(([k]) => [k, []]));
  criteria.forEach((t, i) => {
    const value = t.queries.flatMap(v => v.params.map(([, g]) => g));
    const addKind = k => kind.get(k).push(i + 1);
    if (value.some(g => /\p{Lu}/u.test(g)) || /hoa thường|chữ hoa|viết hoa|in hoa|caps/i.test(t.text)) addKind('hoa-thuong');
    if (value.some(g => /^[\x20-\x7e]*[a-z]{2,}[\x20-\x7e]*$/i.test(g) && g.trim().length >= 3
      && plainTitles.some(x => x.includes(stripDiacritics(g))) && !lowerTitles.some(x => x.includes(g.trim().toLowerCase())))
      || /không dấu|bỏ dấu|thiếu dấu/i.test(t.text)) addKind('khong-dau');
    if (value.some(g => g !== g.trim() || /\s{2,}/.test(g)) || /khoảng trắng|dấu cách/i.test(t.text)) addKind('khoang-trang');
    if (t.queries.some(v => v.params.some(([, g]) => g === '')) || /(tham số|ô tìm|giá trị)[^.;\n]{0,20}(rỗng|trống)/i.test(t.text)) addKind('tham-so-rong');
    if (/tham số (lạ|không hỗ trợ|không có trong|sai tên|không biết)|gõ nhầm tên|không hỗ trợ|unknown param/i.test(t.text)
      || (mentionsError(t.text) && t.queries.some(v => v.params.some(([k]) => demTen.get(k) === 1)))) addKind('tham-so-la');
    if (t.queries.some(v => new Set(v.params.map(([k]) => k)).size >= 2) || /kết hợp|cùng lúc|nhiều bộ lọc/i.test(t.text)) addKind('ket-hop');
    if (/`\[\]`|\s\[\]|mảng rỗng|không có việc nào|0 việc|không có kết quả|không tìm thấy/i.test(t.text)) addKind('khong-ket-qua');
  });
  const storySentence = (story || []).join(' ');
  return {
    hasStory: !!story, storyValid: /(^|[\s(*])(là|as an?)\s[\s\S]*\s(muốn|want)\s[\s\S]*\s(để|so that)\s/i.test(` ${storySentence} `),
    hasCriteria: !!criteriaSection, criteria, kind,
    has400Case: criteria.some(t => /\b400\b|INVALID_/.test(t.text)),
    keepsOldBehavior: criteria.some(t => /npm run check|npm test/.test(t.text)),
    hasOutOfScope: !!outOfScope, outOfScope: extractItems(outOfScope),
  };
}

export const MIN_CRITERIA = 8;
export const MIN_EDGE_KINDS = 5;
export function checkSpec(md, report, taskTitles, label = '') {
  const s = analyzeSpec(md, taskTitles);
  report.check(s.hasStory && s.storyValid, `${label}có mục User story, câu dạng "Là ..., mình muốn ..., để ..."`,
    s.hasStory ? 'Câu user story cần đủ ba ý: là ai, muốn gì, để làm gì.' : 'Chưa thấy tiêu đề "User story".');
  report.check(s.criteria.length >= MIN_CRITERIA, `${label}mục Tiêu chí chấp nhận có ít nhất ${MIN_CRITERIA} tiêu chí (đang có ${s.criteria.length})`,
    s.hasCriteria ? 'Mỗi tiêu chí một dòng đánh số hoặc gạch đầu dòng.' : 'Chưa thấy tiêu đề "Tiêu chí chấp nhận".');
  const unchecked = s.criteria.map((t, i) => ({ ...t, num: i + 1 })).filter(t => !t.checkable);
  report.check(s.criteria.length > 0 && unchecked.length === 0, `${label}mỗi tiêu chí có lệnh (trong backtick) và kết quả mong đợi (mã HTTP, các việc, mã lỗi)`,
    `Tiêu chí chưa kiểm được: ${unchecked.slice(0, 4).map(t => `${t.num} "${t.text.slice(0, 60)}"`).join('; ')}`);
  const found = EDGE_KINDS.filter(([k]) => s.kind.get(k).length);
  const missing = EDGE_KINDS.filter(([k]) => !s.kind.get(k).length).map(([, name]) => name);
  report.check(found.length >= MIN_EDGE_KINDS, `${label}có trường hợp biên của ít nhất ${MIN_EDGE_KINDS} trong 7 loại (đang có ${found.length}: ${found.map(([k, name]) => `${name} ở tiêu chí ${s.kind.get(k).join(', ')}`).join('; ') || 'không'})`,
    `Loại chưa thấy: ${missing.join(', ')}.`);
  report.check(s.has400Case, `${label}có tiêu chí cho đầu vào sai (mã 400 và mã lỗi)`);
  report.check(s.keepsOldBehavior, `${label}có tiêu chí giữ phần cũ chạy đúng (npm run check hoặc npm test)`);
  report.check(s.outOfScope.length >= 2, `${label}mục Ngoài phạm vi có ít nhất 2 dòng (đang có ${s.outOfScope.length})`,
    s.hasOutOfScope ? '' : 'Chưa thấy tiêu đề "Ngoài phạm vi".');
  return s;
}

// ---------- plan ----------
const VAGUE = /thấy ổn|chạy ổn|thấy đúng|hoạt động (tốt|đúng|ổn)|đảm bảo|kiểm tra (thủ công|bằng mắt|lại toàn bộ)|hợp lý|không có lỗi gì|works|looks (good|right)|as expected/i;
const CHECK_COMMAND = /`\s*(node|npm|npx|git|grep|curl|bash|cat|ls|echo)\b[^`]*`/;
export function analyzePlan(md) {
  const list = splitSections(md);
  const task = [];
  list.forEach((m, i) => {
    const h = /^(?:task|bước|phần|nhiệm vụ)\s*(\d+)\b\s*[:.\-–]?\s*(.*)$/i.exec(m.name.replace(/\*/g, ''));
    if (!h || m.section < 2) return;
    const line = [...m.line];
    for (let j = i + 1; j < list.length && list[j].section > m.section; j++) line.push(`${'#'.repeat(list[j].section)} ${list[j].name}`, ...list[j].line);
    task.push({ num: Number(h[1]), name: h[2].trim(), line });
  });
  for (const t of task) {
    const text = t.line.join('\n');
    t.check = [];
    t.line.forEach((d, i) => {
      if (/^\s*(\*\*)?(run|chạy|lệnh kiểm|lệnh)(\*\*)?\s*:/i.test(d) && CHECK_COMMAND.test(d)) {
        const remainder = t.line.slice(i + 1, i + 4).join('\n');
        t.check.push({ command: (CHECK_COMMAND.exec(d) || [''])[0], hasExpected: /^\s*(\*\*)?(expected|mong đợi|kết quả mong đợi|kết quả)(\*\*)?\s*:/im.test(remainder) });
      }
    });
    t.checkLines = t.line.filter(d => /(expected|mong đợi|kiểm tra|kết quả|verify|run|chạy)\s*:?/i.test(d));
    t.vague = t.checkLines.filter(d => VAGUE.test(d)).map(d => d.trim());
    t.hasCheck = t.check.some(k => k.hasExpected);
    t.wholeFeature = /toàn bộ|cả tính năng|tất cả|hoàn thiện|làm (chức năng|tính năng)|whole|entire|full feature|complete feature/i.test(t.name);
    t.references = [...text.split('\n').filter(d => !/produces|tạo ra/i.test(d) && /consumes|^[\s\-*]*(dùng|cần)\s*:|phụ thuộc|cần có|depends|sau khi/i.test(d)).join(' ').matchAll(/task\s*(\d+)/gi)].map(m => Number(m[1]));
  }
  const spec = (/docs\/specs\/[^\s`)"']+\.md/.exec(normalizeText(md)) || [null])[0];
  return { task, spec, lineCount: normalizeText(md).trim().split('\n').length };
}

// Một tiêu chí của spec có lệnh kiểm trong plan khi mọi tên tham số và giá trị (bỏ khoảng trắng đầu cuối) có trong plan.
export function coverage(spec, mdPlan) {
  const plan = normalizeText(mdPlan);
  const lowerPlan = plan.toLowerCase();
  const hasText = g => { const x = g.trim().toLowerCase(); return !x || lowerPlan.includes(x) || lowerPlan.includes(encodeURIComponent(x).toLowerCase()) || lowerPlan.includes(x.replace(/ /g, '+')); };
  const candidates = spec.criteria.filter(t => t.queries.length);
  const covered = candidates.filter(t => t.queries.every(v => v.params.every(([k, g]) => lowerPlan.includes(k.toLowerCase()) && hasText(g))));
  return { covered: covered.length, total: candidates.length, uncovered: candidates.filter(t => !covered.includes(t)) };
}

export function checkPlan(md, report, label = '', mdSpec = null, specExists = null) {
  const p = analyzePlan(md);
  const num = p.task.map(t => t.num);
  const consecutive = num.length > 0 && num.every((n, i) => n === i + 1);
  report.check(p.task.length >= 2 && consecutive, `${label}có ít nhất 2 task, đánh số liên tiếp từ Task 1 (đang có ${p.task.length}: ${num.join(', ') || 'không'})`,
    'Mỗi task một tiêu đề dạng "### Task 1: ...".');
  const missing = p.task.filter(t => !t.hasCheck);
  report.check(p.task.length > 0 && missing.length === 0, `${label}mỗi task có lệnh kiểm (dòng Run: hoặc Chạy: với lệnh trong backtick) và kết quả mong đợi (dòng Expected: hoặc Mong đợi:)`,
    `Task chưa có: ${missing.map(t => `Task ${t.num}`).join(', ')}`);
  const vague = p.task.filter(t => t.vague.length);
  report.check(vague.length === 0, `${label}không task nào kiểm bằng câu mơ hồ ("thấy ổn", "đảm bảo...", "kiểm tra lại toàn bộ")`,
    vague.map(t => `Task ${t.num}: "${t.vague[0].slice(0, 70)}"`).join('; '));
  const to = p.task.filter(t => t.wholeFeature);
  report.check(p.task.length >= 2 && to.length === 0, `${label}không task nào làm hoặc kiểm cả tính năng trong một lần`, to.map(t => `Task ${t.num}: "${t.name}"`).join('; '));
  const wrong = p.task.flatMap(t => t.references.filter(n => n >= t.num).map(n => `Task ${t.num} dùng Task ${n}`));
  report.check(wrong.length === 0, `${label}thứ tự phụ thuộc: task chỉ dùng thứ của task trước nó`, wrong.join('; '));
  let covered = null;
  if (mdSpec) {
    report.check(p.spec && (!specExists || specExists(p.spec)), `${label}plan ghi đường dẫn tới spec trong docs/specs/ và tệp đó có thật (${p.spec || 'chưa ghi'})`);
    covered = coverage(analyzeSpec(mdSpec), md);
    report.check(covered.total > 0 && covered.covered * 2 >= covered.total, `${label}ít nhất một nửa tiêu chí của spec có lệnh kiểm trong plan (đang có ${covered.covered}/${covered.total})`,
      `Tiêu chí chưa có trong plan: ${covered.uncovered.slice(0, 4).map(t => (t.queries[0] || {}).requestPath).join(', ')}`);
  }
  return { ...p, covered };
}

// ---------- bảng Markdown, báo cáo ----------
function splitCells(line) {
  const o = [];
  let cur = '';
  let inCode = false;
  for (const c of line.trim().replace(/^\|/, '').replace(/\|$/, '')) {
    if (c === '`') inCode = !inCode;
    if (c === '|' && !inCode) { o.push(cur.trim()); cur = ''; } else cur += c;
  }
  o.push(cur.trim());
  return o;
}
export function readTable(md, firstColumn, secondColumn) {
  const line = normalizeText(md).split('\n');
  for (let i = 0; i < line.length - 1; i++) {
    if (!line[i].trim().startsWith('|')) continue;
    const header = splitCells(line[i]);
    if (header[0] !== firstColumn || (secondColumn && header[1] !== secondColumn) || !/^\|?\s*:?-{3,}/.test(line[i + 1].trim())) continue;
    const row = [];
    for (let j = i + 2; j < line.length && line[j].trim().startsWith('|'); j++) row.push(splitCells(line[j]));
    return { header, row };
  }
  return null;
}
const rowFilled = (h, columnCount) => h.length >= columnCount && h.slice(0, columnCount).every(isFilled);
const dashLine = (md, name) => ((new RegExp(`^- ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^:\\n]*:(.*)$`, 'm').exec(normalizeText(md)) || [])[1] || '').trim();

export class Report {
  constructor(title) { this.title = title; this.section = []; this.notes = []; }
  check(passed, name, hint = '') { this.section.push({ passed: !!passed, name, hint }); return !!passed; }
  note(line) { this.notes.push(line); }
  in() {
    console.log(this.title);
    for (const m of this.section) {
      console.log(`  ${m.passed ? 'Đạt     ' : 'Chưa đạt'}  ${m.name}`);
      if (!m.passed && m.hint) console.log(`            ${m.hint}`);
    }
    const passed = this.section.filter(m => m.passed).length;
    console.log(`Kết quả: ${passed}/${this.section.length} mục đạt.`);
    if (this.notes.length) {
      console.log('Thông tin thêm (không tính vào số mục):');
      for (const d of this.notes) console.log(`  ${d}`);
    }
    return passed === this.section.length ? 0 : 1;
  }
}
function requireCleanStatus(repo, report, name) {
  const st = git(repo, ['status', '--porcelain']).trim();
  return report.check(st === '', `${name}\`git status\` sạch, mọi thay đổi đã commit`, `Còn: ${st.split('\n').slice(0, 5).join('; ')}`);
}
function taskTitlesAt(repo, sha) {
  try { return JSON.parse(readFileAtCommit(repo, sha, 'data/tasks.json')).map(t => t.title); } catch { return []; }
}
function baseTaskTitles() {
  try { return JSON.parse(fs.readFileSync(path.join(HERE, 'starter', 'todo-api-base', 'data', 'tasks.json'), 'utf8')).map(t => t.title); } catch { return []; }
}

// ---------- nhật ký ----------
const TURN_KINDS = /^(câu mở|lựa chọn|cách làm|trình bày lại|khác)/i;
const TURN_SOURCES = /^(lời chị linh|lời hà|mình quyết|đồng ý đề xuất)/i;
export function checkLog(md, report) {
  if (!report.check(md !== null, 'Nhật ký: có LOG.md trong commit cuối')) return;
  report.check(isFilled(dashLine(md, 'Bản Antigravity')) && isFilled(dashLine(md, 'Preset quyền')), 'Nhật ký: ghi bản Antigravity và preset quyền đang dùng');
  const b = readTable(md, 'Lượt', 'Agent hỏi hoặc đề xuất');
  const row = b ? b.row.filter(h => rowFilled(h, 5)) : [];
  const questions = row.filter(h => h[1].includes('?'));
  report.check(questions.length >= 3, `Nhật ký brainstorm: ít nhất 3 lượt agent đặt câu hỏi, chép câu có dấu hỏi (đang có ${questions.length} trong ${row.length} lượt)`);
  const badKinds = row.filter(h => !TURN_KINDS.test(h[2]) || !TURN_SOURCES.test(h[4]));
  report.check(row.length > 0 && badKinds.length === 0, 'Nhật ký brainstorm: cột Loại và cột Nguồn ghi đúng một trong các chữ đã cho',
    `Lượt chưa đúng: ${badKinds.slice(0, 3).map(h => h[0]).join(', ')}`);
  report.check(row.some(h => /^lời (chị linh|hà)/i.test(h[4])), 'Nhật ký brainstorm: có câu trả lời chép từ lời chị Linh hoặc Hà (hỏi người yêu cầu, không tự đoán)');
  const decisions = extractItems(sectionContent(md, /quyết định đã chốt/i)).filter(d => /^[-*]/.test(d));
  report.check(decisions.length >= 5, `Nhật ký: mục Quyết định đã chốt có ít nhất 5 quyết định (đang có ${decisions.length})`);
  const missingLines = ['Tên tệp spec', '`node check.mjs spec', 'Tên tệp plan', '`node check.mjs plan'].filter(n => !isFilled(dashLine(md, n)));
  report.check(missingLines.length === 0, 'Nhật ký: mục Duyệt spec, Lập plan ghi tên tệp và kết quả check.mjs', `Dòng còn trống: ${missingLines.join(', ')}`);
  const stats = readTable(md, 'Phần', 'Lượt gửi cho agent');
  const pick = name => { const h = (stats ? stats.row : []).find(x => new RegExp(name, 'i').test(x[0])); return h ? firstNumber(h[1]) : null; };
  report.check(pick('brainstorm') !== null && pick('plan') !== null, 'Nhật ký: bảng Số liệu ghi lượt gửi cho agent của phần Brainstorm và Plan');
  return { row, decisions, brainstormTurns: pick('brainstorm'), planTurns: pick('plan') };
}

// ---------- repo lab ----------
const isCommit = (c, re) => re.test(c.title);
const RE_BRAIN = /^brainstorm\b/i;
const RE_SPEC = /^spec\b/i;
const RE_PLAN = /^plan\b(?!\s*tự viết)/i;
const RE_OWN_PLAN = /^plan\s*tự viết/i;

export function findLabCommits(repo) {
  const commit = listCommits(repo);
  const iBrainstorm = commit.findIndex(c => isCommit(c, RE_BRAIN));
  const iSpec = commit.findIndex((c, i) => i > iBrainstorm && isCommit(c, RE_SPEC));
  const iPlan = commit.findIndex((c, i) => i > iSpec && isCommit(c, RE_PLAN));
  const iOwnPlan = commit.findIndex(c => isCommit(c, RE_OWN_PLAN));
  const head = commit.at(-1);
  const specs = head ? listFiles(repo, head.sha).filter(t => t.startsWith(SPEC_DIR) && t.endsWith('.md')) : [];
  const plans = head ? listFiles(repo, head.sha).filter(t => t.startsWith(PLAN_DIR) && t.endsWith('.md')) : [];
  const specFile = iSpec > 0 ? (addedFiles(repo, commit[iSpec - 1].sha, commit[iSpec].sha).find(t => t.startsWith(SPEC_DIR)) || specs[0]) : specs[0];
  const planFile = iPlan > 0 ? (addedFiles(repo, commit[iPlan - 1].sha, commit[iPlan].sha).find(t => t.startsWith(PLAN_DIR)) || plans[0]) : plans[0];
  return { commit, iBrainstorm, iSpec, iPlan, iOwnPlan, head, specFile, planFile };
}

export function checkLab(repo, report) {
  if (!report.check(isRepo(repo), 'Thư mục là một repo git', `Không thấy repo git ở ${repo}. Dựng bằng: node starter/setup-repo.js`)) return report;
  const r = findLabCommits(repo);
  const { commit } = r;
  const base = commit[0];
  report.check(base && base.title === BASE_TITLE, `Commit đầu là "${BASE_TITLE}" do setup-repo.js dựng`);
  const changedOutside = (i, re, name) => {
    if (i <= 0) return [];
    return changedFiles(repo, commit[i - 1].sha, commit[i].sha).filter(t => t !== 'LOG.md' && !re.test(t));
  };
  const brainstormFiles = r.iBrainstorm > 0 ? changedFiles(repo, commit[r.iBrainstorm - 1].sha, commit[r.iBrainstorm].sha) : [];
  report.check(r.iBrainstorm > 0 && brainstormFiles.length === 1 && brainstormFiles[0] === 'LOG.md', 'Có commit "Brainstorm ..." sau điểm xuất phát, chỉ đổi LOG.md',
    r.iBrainstorm > 0 ? `Commit đổi: ${brainstormFiles.join(', ')}` : 'Chưa có commit có tiêu đề bắt đầu bằng "Brainstorm".');
  const addedSpecs = r.iSpec > 0 ? addedFiles(repo, commit[r.iSpec - 1].sha, commit[r.iSpec].sha).filter(t => t.startsWith(SPEC_DIR)) : [];
  const outsideSpec = changedOutside(r.iSpec, /^docs\/specs\//);
  report.check(r.iSpec > 0 && addedSpecs.length === 1 && outsideSpec.length === 0, 'Có commit "Spec ..." sau commit Brainstorm, thêm đúng một tệp trong docs/specs/ (và LOG.md)',
    r.iSpec > 0 ? `Thêm spec: ${addedSpecs.join(', ') || 'không'}; đổi thêm: ${outsideSpec.join(', ') || 'không'}` : 'Chưa có commit "Spec ..." sau commit "Brainstorm ...".');
  const addedPlans = r.iPlan > 0 ? addedFiles(repo, commit[r.iPlan - 1].sha, commit[r.iPlan].sha).filter(t => t.startsWith(PLAN_DIR)) : [];
  const outsidePlan = changedOutside(r.iPlan, /^docs\/plans\//);
  report.check(r.iPlan > 0 && addedPlans.length === 1 && outsidePlan.length === 0, 'Có commit "Plan ..." sau commit Spec, thêm đúng một tệp trong docs/plans/ (và LOG.md)',
    r.iPlan > 0 ? `Thêm plan: ${addedPlans.join(', ') || 'không'}; đổi thêm: ${outsidePlan.join(', ') || 'không'}` : 'Chưa có commit "Plan ..." sau commit "Spec ...".');
  const codeChanges = base ? changedFiles(repo, base.sha, r.head.sha).filter(t => UNCHANGED_PATHS.test(t)) : [];
  report.check(base && codeChanges.length === 0, 'Không đổi mã và dữ liệu: src/, test/, data/, scripts/, tools/, package.json, AGENTS.md, docs/api.md giữ như điểm xuất phát',
    `Đã đổi: ${codeChanges.slice(0, 6).join(', ')} (buổi này chỉ làm spec và plan; agent xin sửa mã thì từ chối, gõ lại "Chưa viết code, chỉ làm spec và plan.")`);
  requireCleanStatus(repo, report, '');
  const name = taskTitlesAt(repo, base ? base.sha : 'HEAD');
  const mdSpec = r.specFile ? readFileAtCommit(repo, r.head.sha, r.specFile) : null;
  if (report.check(mdSpec !== null, `Spec: có tệp spec trong docs/specs/ (${r.specFile || 'chưa có'})`)) checkSpec(mdSpec, report, name, 'Spec: ');
  const mdPlan = r.planFile ? readFileAtCommit(repo, r.head.sha, r.planFile) : null;
  const headFiles = new Set(listFiles(repo, r.head.sha));
  if (report.check(mdPlan !== null, `Plan: có tệp plan trong docs/plans/ (${r.planFile || 'chưa có'})`)) {
    checkPlan(mdPlan, report, 'Plan: ', mdSpec, p => headFiles.has(p));
  }
  checkLog(readFileAtCommit(repo, r.head.sha, 'LOG.md'), report);
  for (let i = 1; i < commit.length; i++) {
    const changed = changedFiles(repo, commit[i - 1].sha, commit[i].sha);
    report.note(`${commit[i].sha.slice(0, 7)} "${commit[i].title}": ${changed.length} tệp đổi (${changed.join(', ')})`);
  }
  return report;
}

// ---------- Nâng cao: plan tự viết và plan của agent ----------
export const COMPARISON_ROWS = ['Số task', 'Task có lệnh kiểm và kết quả mong đợi', 'Task kiểm mơ hồ hoặc không có lệnh kiểm',
  'Tham chiếu tới task chưa làm (sai thứ tự)', 'Tiêu chí của spec có lệnh kiểm trong plan', 'Số dòng của plan'];
export function planStats(md, mdSpec) {
  const p = analyzePlan(md);
  const covered = coverage(analyzeSpec(mdSpec || ''), md);
  return [p.task.length, p.task.filter(t => t.hasCheck && !t.vague.length).length, p.task.filter(t => !t.hasCheck || t.vague.length).length,
    p.task.reduce((a, t) => a + t.references.filter(n => n >= t.num).length, 0), `${covered.covered}/${covered.total}`, p.lineCount].map(String);
}
export function measureAdvanced(repo) {
  if (!isRepo(repo)) return { problems: `Không thấy repo git ở ${repo}.` };
  const r = findLabCommits(repo);
  if (r.iOwnPlan === -1) return { problems: 'Chưa có commit "Plan tự viết ...".' };
  if (r.iPlan === -1) return { problems: 'Chưa có commit "Plan ..." (plan của agent).' };
  const ownPlan = readFileAtCommit(repo, r.commit[r.iOwnPlan].sha, 'docs/own-plan.md');
  const agent = readFileAtCommit(repo, r.commit[r.iPlan].sha, r.planFile);
  const spec = readFileAtCommit(repo, r.head.sha, r.specFile || '');
  if (!ownPlan || !agent) return { problems: 'Không đọc được docs/own-plan.md hoặc plan của agent.' };
  return { r, a: planStats(ownPlan, spec), b: planStats(agent, spec), ownPlan, agent, spec };
}
function printPlanComparison(repo) {
  const k = measureAdvanced(repo);
  if (k.problems) { console.log(k.problems); return 1; }
  console.log(`Plan tự viết: docs/own-plan.md ở commit ${k.r.commit[k.r.iOwnPlan].sha.slice(0, 7)}; plan của agent: ${k.r.planFile} ở commit ${k.r.commit[k.r.iPlan].sha.slice(0, 7)}.`);
  console.log('\nChép bảng dưới vào mục 1 của PLAN_COMPARISON.md:\n');
  console.log('| Tiêu chí | Plan tự viết | Plan của agent |');
  console.log('|---|---|---|');
  COMPARISON_ROWS.forEach((t, i) => console.log(`| ${t} | ${k.a[i]} | ${k.b[i]} |`));
  return 0;
}
export function checkAdvanced(repo, report) {
  if (!report.check(isRepo(repo), 'Thư mục là một repo git')) return report;
  const r = findLabCommits(repo);
  const changedOwnPlan = r.iOwnPlan > 0 ? changedFiles(repo, r.commit[r.iOwnPlan - 1].sha, r.commit[r.iOwnPlan].sha).filter(t => t !== 'LOG.md') : [];
  report.check(r.iOwnPlan > r.iSpec && r.iSpec > 0 && (r.iPlan === -1 || r.iOwnPlan < r.iPlan) && changedOwnPlan.length === 1 && changedOwnPlan[0] === 'docs/own-plan.md',
    'Có commit "Plan tự viết ..." sau commit Spec, trước commit Plan của agent, chỉ thêm docs/own-plan.md',
    r.iOwnPlan > 0 ? `Commit ở vị trí ${r.iOwnPlan + 1} (Spec ${r.iSpec + 1}, Plan ${r.iPlan + 1}); đổi: ${changedOwnPlan.join(', ')}` : 'Chưa có commit "Plan tự viết ...".');
  const ownPlan = r.iOwnPlan > 0 ? readFileAtCommit(repo, r.commit[r.iOwnPlan].sha, 'docs/own-plan.md') : null;
  const spec = r.specFile ? readFileAtCommit(repo, r.head.sha, r.specFile) : null;
  if (ownPlan) checkPlan(ownPlan, report, 'Plan tự viết: ', spec, () => true);
  const comparisonText = readFileAtCommit(repo, r.head.sha, 'PLAN_COMPARISON.md');
  const bang = readTable(comparisonText, 'Tiêu chí', 'Plan tự viết');
  const lookup = new Map((bang ? bang.row : []).map(h => [h[0].replace(/\s+/g, ' ').trim().toLowerCase(), h.slice(1).map(o => o.replace(/`/g, '').trim())]));
  const complete = COMPARISON_ROWS.every(t => { const o = lookup.get(t.toLowerCase()); return o && isFilled(o[0]) && isFilled(o[1]); });
  report.check(complete, `PLAN_COMPARISON.md: bảng số liệu đủ ${COMPARISON_ROWS.length} dòng, hai cột`, 'Chép bảng từ: node check.mjs compare-plans <repo>');
  const k = measureAdvanced(repo);
  const mismatches = [];
  if (!k.problems) COMPARISON_ROWS.forEach((t, i) => { const o = lookup.get(t.toLowerCase()) || []; if (o[0] !== k.a[i]) mismatches.push(`${t} (tự viết): ghi "${o[0] ?? ''}", đo ${k.a[i]}`); if (o[1] !== k.b[i]) mismatches.push(`${t} (agent): ghi "${o[1] ?? ''}", đo ${k.b[i]}`); });
  else mismatches.push(k.problems);
  report.check(complete && mismatches.length === 0, 'PLAN_COMPARISON.md: số khớp số đo lại', mismatches.slice(0, 3).join('; '));
  const rows = readTable(comparisonText, 'Điểm khác (tiêu chí, tự viết, agent)');
  const rowCount = rows ? rows.row.filter(h => rowFilled(h, 3)).length : 0;
  report.check(rowCount >= 2, `PLAN_COMPARISON.md: bảng từng điểm khác có ít nhất 2 dòng đã điền (đang có ${rowCount})`);
  const conclusion = extractItems(sectionContent(comparisonText || '', /kết luận/i)).filter(d => /\d/.test(d));
  report.check(conclusion.length >= 3, `PLAN_COMPARISON.md: phần kết luận có ít nhất 3 câu dẫn số (đang có ${conclusion.length})`);
  requireCleanStatus(repo, report, '');
  return report;
}

// ---------- phản biện ----------
export const CRITIQUE_TITLES = ['Chuẩn bị: todo-api có AGENTS.md', 'Spec: sắp xếp danh sách việc', 'Plan: sắp xếp danh sách việc'];
export const CRITIQUE_SPEC = 'docs/specs/sort-tasks.md';
export const CRITIQUE_PLAN = 'docs/plans/sort-tasks.md';
const CRITIQUE_SOURCES = [['Dữ liệu', /^dữ liệu/i], ['Mã', /^mã/i], ['Đối chiếu', /^đối chiếu/i]];

export function checkCritique(repo, report) {
  if (!report.check(isRepo(repo), 'Thư mục là một repo git', `Không thấy repo git ở ${repo}. Dựng bằng: node setup-repo.js`)) return null;
  const commit = listCommits(repo);
  report.check(CRITIQUE_TITLES.every((t, i) => commit[i] && commit[i].title === t), 'Ba commit đầu do setup-repo.js dựng còn nguyên', 'Không sửa lịch sử cũ; bản sửa nằm ở commit mới.');
  report.check(commit.length > 3, 'Có commit bản sửa sau commit Plan của agent', 'Sửa xong thì git add, git commit.');
  requireCleanStatus(repo, report, '');
  const head = commit.at(-1).sha;
  const approvedCommit = commit[2] ? commit[2].sha : head;
  const changed = changedFiles(repo, approvedCommit, head);
  const outside = changed.filter(t => ![CRITIQUE_SPEC, CRITIQUE_PLAN, 'LOG.md'].includes(t));
  report.check(outside.length === 0, 'Chỉ sửa spec, plan và thêm LOG.md (bài phản biện tài liệu, không viết mã)', `Còn đổi: ${outside.join(', ')}`);
  const name = taskTitlesAt(repo, commit[0] ? commit[0].sha : head);
  const mdSpec = readFileAtCommit(repo, head, CRITIQUE_SPEC);
  const mdSpecOld = readFileAtCommit(repo, approvedCommit, CRITIQUE_SPEC);
  let s = null;
  if (report.check(mdSpec !== null, `Spec còn ở ${CRITIQUE_SPEC}`)) {
    s = analyzeSpec(mdSpec, name);
    const old = analyzeSpec(mdSpecOld || '', name);
    report.check(s.hasStory && s.storyValid && s.outOfScope.length >= 2, 'Spec sau khi sửa vẫn có User story và Ngoài phạm vi');
    const unchecked = s.criteria.map((t, i) => ({ ...t, num: i + 1 })).filter(t => !t.checkable);
    report.check(s.criteria.length > 0 && unchecked.length === 0, 'Spec: mỗi tiêu chí có lệnh và kết quả mong đợi đúng từng việc hoặc mã lỗi',
      `Tiêu chí chưa kiểm được: ${unchecked.slice(0, 3).map(t => `${t.num} "${t.text.slice(0, 60)}"`).join('; ')}`);
    report.check(s.criteria.length > old.criteria.length, `Spec: có thêm tiêu chí so với bản của agent (${old.criteria.length} → ${s.criteria.length})`);
  }
  const mdPlan = readFileAtCommit(repo, head, CRITIQUE_PLAN);
  // Không in chi tiết task nào chưa đạt: tìm chỗ là việc của người phản biện.
  const quietReport = { check: (passed, name) => report.check(passed, name) };
  if (report.check(mdPlan !== null, `Plan còn ở ${CRITIQUE_PLAN}`)) checkPlan(mdPlan, quietReport, 'Plan: ', mdSpec, p => p === CRITIQUE_SPEC);
  const md = readFileAtCommit(repo, head, 'LOG.md');
  if (!report.check(md !== null, 'Có LOG.md trong commit cuối', 'Chép ai-critique/LOG.md vào todo-sort, điền rồi commit.')) return { commit, head, md: null, row: [] };
  const bang = readTable(md, 'Chỗ trong tài liệu (tệp, dòng)');
  const row = bang ? bang.row.filter(h => rowFilled(h, 5)) : [];
  report.check(row.length >= 6, `Nhật ký có ít nhất 6 dòng đã điền (đang có ${row.length})`);
  report.check(row.filter(h => /^giữ/i.test(h[2])).length >= 2, 'Có ít nhất 2 dòng "Giữ"');
  const badDecisions = row.filter(h => !/^(giữ|sửa|loại bỏ)/i.test(h[2]));
  report.check(row.length > 0 && badDecisions.length === 0, 'Cột "Quyết định" của mọi dòng là Giữ, Sửa hoặc Loại bỏ', `Dòng chưa đúng: ${badDecisions.map(h => h[2]).slice(0, 3).join(' | ')}`);
  report.check(row.length > 0 && row.every(h => hasCommand(h[4])), 'Cột "Bằng chứng" của mọi dòng có lệnh đã chạy (trong dấu backtick)');
  const missing = CRITIQUE_SOURCES.filter(([, re]) => !row.some(h => re.test(h[1]))).map(([t]) => t);
  report.check(row.length > 0 && missing.length === 0, 'Đủ ba nguồn: Dữ liệu, Mã, Đối chiếu, mỗi nguồn ít nhất một dòng', `Còn thiếu: ${missing.join(', ')}.`);
  const missingLines = ['Agent báo', 'Số tiêu chí của spec trước khi sửa', 'Số task của plan trước khi sửa', '`node ../../check.mjs critique .` trước khi sửa']
    .filter(n => !isFilled(dashLine(md, n)));
  report.check(missingLines.length === 0, 'Đã ghi lời báo của agent, số tiêu chí, số task và kết quả kiểm trước khi sửa', `Dòng còn trống: ${missingLines.join(', ')}.`);
  return { commit, head, md, row, s };
}

// ---------- chạy ----------
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [a, b, c] = process.argv.slice(2);
  const readText = p => normalizeText(fs.readFileSync(p, 'utf8'));
  let code;
  if (a === 'spec' && b) {
    if (!fs.existsSync(b)) { console.log(`Không thấy tệp ${b}.`); process.exit(2); }
    const report = new Report(`Kiểm spec: ${path.resolve(b)}`);
    let name = baseTaskTitles();
    for (let d = path.dirname(path.resolve(b)); d !== path.dirname(d); d = path.dirname(d)) {
      const f = path.join(d, 'data', 'tasks.json');
      if (fs.existsSync(f)) { try { name = JSON.parse(fs.readFileSync(f, 'utf8')).map(t => t.title); } catch { /* giữ tên gốc */ } break; }
    }
    checkSpec(readText(b), report, name);
    code = report.in();
  } else if (a === 'plan' && b) {
    if (!fs.existsSync(b) || (c && !fs.existsSync(c))) { console.log(`Không thấy tệp ${!fs.existsSync(b) ? b : c}.`); process.exit(2); }
    const report = new Report(`Kiểm plan: ${path.resolve(b)}${c ? ` (spec: ${path.resolve(c)})` : ''}`);
    let base = path.dirname(path.resolve(b));
    while (base !== path.dirname(base) && !fs.existsSync(path.join(base, 'docs'))) base = path.dirname(base);
    checkPlan(readText(b), report, '', c ? readText(c) : null, p => fs.existsSync(path.join(base, p)));
    code = report.in();
  } else if (a === 'compare-plans' && b) code = printPlanComparison(path.resolve(b));
  else if (a === 'advanced' && b) {
    const report = new Report(`Kiểm phần Nâng cao (plan tự viết, so sánh) - repo: ${path.resolve(b)}`);
    checkAdvanced(path.resolve(b), report);
    code = report.in();
  } else if (a === 'critique' && b) {
    const report = new Report(`Kiểm bài phản biện mã AI - repo: ${path.resolve(b)}`);
    checkCritique(path.resolve(b), report);
    code = report.in();
  } else if (a && !b && !['spec', 'plan', 'compare-plans', 'advanced', 'critique'].includes(a)) {
    const report = new Report(`Kiểm repo lab Session 08: ${path.resolve(a)}`);
    checkLab(path.resolve(a), report);
    code = report.in();
  } else {
    console.log('Cách dùng: node check.mjs <todo-api> | spec <tệp> | plan <tệp> [tệp spec] | compare-plans <todo-api> | advanced <todo-api> | critique <todo-sort>');
    code = 2;
  }
  process.exit(code);
}
