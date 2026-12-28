// Локальные секреты (OWNER_PASSWORD, ключ Anthropic, бот Telegram) без файла в папке проекта.
// Файл .dev.vars читает любая программа, запущенная в проекте, в том числе агент. Здесь значения лежат
// в связке ключей macOS одной записью, и на каждое чтение нужен отпечаток (Touch ID): его спрашивает
// маленькая программа scripts/dev-vars-touchid.swift, и только ей связка отдаёт запись.
//
//   node scripts/dev-vars.mjs save              .dev.vars → связка ключей (потом файл удалить руками)
//   node scripts/dev-vars.mjs restore           связка ключей → .dev.vars (чтобы поправить значения)
//   node scripts/dev-vars.mjs run <команда…>    запустить команду со значениями в окружении
//   node scripts/dev-vars.mjs run --clean <команда…>   то же, но из окружения остаются только секреты и самое
//                                               нужное: wrangler отдаёт воркеру всё окружение целиком
//
// Если вместо отпечатка появилось окно «security wants to use…» с паролем, запись читает чужая программа:
// нажать Deny. Значения нигде не выводятся.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const SERVICE = process.env.DEV_VARS_SERVICE || 'mafia-stats-dev-vars';
const FILE = resolve(import.meta.dirname, '../.dev.vars');
const SOURCE = resolve(import.meta.dirname, 'dev-vars-touchid.swift');
// Вне проекта: собранную программу не должен подменить тот, кто пишет в папку проекта.
const HELPER = join(homedir(), 'Library/Application Support/mafia-stats-dev-vars/touchid');
const [mode, ...given] = process.argv.slice(2);
const clean = given[0] === '--clean';
const rest = clean ? given.slice(1) : given;
// Что нужно самой программе, чтобы запуститься и рисовать в терминале. Остальное воркеру ни к чему.
const KEPT = /^(?:PATH|HOME|USER|LOGNAME|SHELL|TERM|COLORTERM|LANG|LC_\w+|TMPDIR|NO_COLOR|FORCE_COLOR|CI|WRANGLER_\w+|CLOUDFLARE_\w+|DEV_VARS_\w+)$/;

/** Строки KEY=VALUE; комментарии и пустые строки пропускаются, кавычки вокруг значения снимаются. */
function parse(text) {
  const vars = {};
  for (const line of text.split('\n')) {
    const found = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (found) vars[found[1]] = found[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return vars;
}

/** Текст записи из связки ключей или null: записи или программы нет, отпечаток не дан, не macOS. */
function fromKeychain() {
  if (process.platform !== 'darwin' || !existsSync(HELPER)) return null;
  const result = spawnSync(HELPER, ['get', SERVICE], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return result.error || result.status !== 0 ? null : result.stdout;
}

/** Собирает программу заново. Жёсткий режим подписи не даёт подсунуть ей чужую библиотеку и обойти отпечаток. */
function build() {
  mkdirSync(dirname(HELPER), { recursive: true });
  const compiled = spawnSync('swiftc', ['-O', SOURCE, '-o', HELPER], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (compiled.error || compiled.status !== 0) return false;
  return spawnSync('codesign', ['--force', '--sign', '-', '--options', 'runtime', HELPER], { stdio: 'ignore' }).status === 0;
}

function save() {
  if (process.platform !== 'darwin') return fail('Связка ключей есть только в macOS.');
  if (!existsSync(FILE)) return fail('Нет файла .dev.vars: сохранять нечего.');
  const text = readFileSync(FILE, 'utf8');
  const names = Object.keys(parse(text));
  if (names.length === 0) return fail('В .dev.vars нет ни одной строки KEY=VALUE.');
  if (!build()) return fail('Не собралась scripts/dev-vars-touchid.swift: нужны Xcode Command Line Tools (xcode-select --install).');
  // Запись, сделанная раньше другой программой, мешала бы: её связка этой программе не отдаст.
  spawnSync('security', ['delete-generic-password', '-s', SERVICE], { stdio: 'ignore' });
  // Значение идёт через stdin, чтобы не появиться в списке процессов.
  const result = spawnSync(HELPER, ['set', SERVICE], { input: text, stdio: ['pipe', 'ignore', 'inherit'] });
  if (result.error || result.status !== 0) return fail('Связка ключей не приняла запись.');
  console.log(`Сохранено в связку ключей, запись «${SERVICE}»: ${names.join(', ')}.`);
  console.log('Проверьте, что всё работает: npm run dev (попросит отпечаток). Потом удалите файл: rm .dev.vars');
}

function restore() {
  if (existsSync(FILE)) return fail('Файл .dev.vars уже есть: сначала уберите его.');
  const text = fromKeychain();
  if (text === null) return fail(`Запись «${SERVICE}» не прочитана: её нет или отпечаток не дан. Создать: npm run vars:save`);
  writeFileSync(FILE, text, { mode: 0o600 });
  console.log('Записан .dev.vars. Поправьте значения, затем: npm run vars:save и rm .dev.vars');
}

function run() {
  if (rest.length === 0) return fail('Какую команду запустить?');
  let extra = {};
  // Пока файл на месте, wrangler и тесты берут значения из него, как раньше. Вложенный запуск (playwright
  // сам поднимает npm run dev) получает значения от внешнего и не спрашивает связку второй раз.
  if (!existsSync(FILE) && !process.env.DEV_VARS_LOADED) {
    const text = fromKeychain();
    if (text === null) console.error(`Локальные секреты не загружены: нет .dev.vars и не прочитана запись «${SERVICE}» в связке ключей.`);
    // Без .dev.vars wrangler dev берёт секреты из окружения только с этим флагом.
    else extra = { ...parse(text), CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true', DEV_VARS_LOADED: '1', DEV_VARS_NAMES: Object.keys(parse(text)).join(',') };
  }
  const all = { ...process.env, ...extra };
  const secrets = new Set((all.DEV_VARS_NAMES ?? '').split(',').filter(Boolean));
  const env = clean && all.DEV_VARS_LOADED ? Object.fromEntries(Object.entries(all).filter(([name]) => KEPT.test(name) || secrets.has(name))) : all;
  const child = spawn(rest[0], rest.slice(1), { stdio: 'inherit', env });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('error', () => fail(`Не удалось запустить: ${rest[0]}`));
  child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (mode === 'save') save();
else if (mode === 'restore') restore();
else if (mode === 'run') run();
else fail('Использование: node scripts/dev-vars.mjs save | restore | run <команда…>');
