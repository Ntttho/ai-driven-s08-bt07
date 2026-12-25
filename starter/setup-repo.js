// Dựng repo todo-api cho lab Session 08. Đứng ở thư mục chứa starter (ví dụ D:\aidd-s08) rồi gõ:
//
//   node starter/setup-repo.js                     dựng todo-api
//   node starter/setup-repo.js --name todo-api-2   dựng thêm một repo khác tên (làm lại khi lỡ hỏng)
//
// Repo là todo-api của buổi 6 (Node thuần, node:http), có sẵn AGENTS.md của nhóm (Antigravity tự nạp tệp này) và mẫu LOG.md.
// Repo có đúng một commit "Điểm xuất phát: todo-api có AGENTS.md". Tác giả và ngày cố định nên mã commit
// giống nhau trên mọi máy. Không sửa tệp này.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const STARTER = __dirname;
const BASE_DIR = path.join(STARTER, 'todo-api-base');
const TITLE = 'Điểm xuất phát: todo-api có AGENTS.md';

const cliArgs = process.argv.slice(2);
const name = cliArgs[0] === '--name' && cliArgs[1] ? cliArgs[1] : 'todo-api';
const dest = path.resolve(path.dirname(STARTER), name);

function copyTree(source, target) {
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const a = path.join(source, entry.name);
    const b = path.join(target, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(b, { recursive: true });
      copyTree(a, b);
    } else fs.copyFileSync(a, b);
  }
}

function git(args) {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Linh', GIT_AUTHOR_EMAIL: 'linh@example.com', GIT_AUTHOR_DATE: '2026-12-16T08:00:00+07:00',
    GIT_COMMITTER_NAME: 'Linh', GIT_COMMITTER_EMAIL: 'linh@example.com', GIT_COMMITTER_DATE: '2026-12-16T08:00:00+07:00',
  };
  return execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.quotepath=false', ...args], {
    cwd: dest, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

if (fs.existsSync(dest)) {
  console.log(`Đã có ${dest}. Muốn dựng lại từ đầu thì đổi tên thư mục đó, hoặc dùng --name <tên khác>.`);
  process.exit(1);
}
fs.mkdirSync(dest, { recursive: true });
copyTree(BASE_DIR, dest);
fs.copyFileSync(path.join(STARTER, 'templates', 'LOG.md'), path.join(dest, 'LOG.md'));
git(['init', '-q', '-b', 'main']);
git(['config', 'core.autocrlf', 'false']);
git(['config', 'core.quotepath', 'false']);
git(['add', '-A']);
git(['commit', '-q', '-m', TITLE]);
console.log(`Đã dựng repo ${dest}`);
console.log(git(['log', '--oneline']).trim());

// Chạy thử lệnh kiểm của nhóm để biết repo chạy được trên máy này.
const nameCheck = spawnSync(process.execPath, [path.join('scripts', 'check-names.js')], { cwd: dest, encoding: 'utf8' });
const t = spawnSync(process.execPath, ['--test', '--test-reporter=tap'], { cwd: dest, encoding: 'utf8' });
const m = /# tests (\d+)[\s\S]*?# pass (\d+)/.exec(t.stdout || '');
console.log(`${(nameCheck.stdout || '').trim() || 'Kiểm tên: không chạy được'} Test: ${m ? `${m[2]}/${m[1]} qua` : 'không chạy được'}.`);
