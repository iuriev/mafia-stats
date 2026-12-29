// Локальные секреты (dev-vars.mjs). Скрипт копируется во временную папку, HOME и программы (swiftc, codesign, security,
// программа с Touch ID) — подставные: настоящие .dev.vars и связка ключей не затрагиваются.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, 'dev-vars.mjs');
const VARS = '# комментарий\nOWNER_PASSWORD="pa ss=1"\n\nBOT = x\n';
let dir;
let file;
let helper;

const program = (path, body) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
};
/** Запуск копии скрипта; окружение — только заданное, без настоящих секретов. */
const run = (args, env = {}) =>
  spawnSync(process.execPath, [join(dir, 'scripts/dev-vars.mjs'), ...args], {
    encoding: 'utf8',
    env: { PATH: `${join(dir, 'bin')}:/usr/bin:/bin`, HOME: join(dir, 'home'), DEV_VARS_SERVICE: 'mafia-stats-test', ...env },
  });
/** Команда, которая печатает своё окружение. */
const PRINT = [process.execPath, '-e', 'console.log(JSON.stringify(process.env))'];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dev-vars-'));
  file = join(dir, '.dev.vars');
  helper = join(dir, 'home/Library/Application Support/mafia-stats-dev-vars/touchid');
  mkdirSync(join(dir, 'scripts'));
  copyFileSync(SCRIPT, join(dir, 'scripts/dev-vars.mjs'));
  for (const name of ['swiftc', 'codesign', 'security']) program(join(dir, 'bin', name), 'exit 1');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('dev-vars: на любой системе', () => {
  it('без команды и с неизвестной — подсказка и код 1', () => {
    expect(run([])).toMatchObject({ status: 1, stderr: expect.stringContaining('Использование') });
    expect(run(['run'])).toMatchObject({ status: 1, stderr: expect.stringContaining('Какую команду') });
  });

  it('run: код выхода команды сохраняется — упавшие e2e не станут зелёными', () => {
    expect(run(['run', process.execPath, '-e', 'process.exit(7)']).status).toBe(7);
    expect(run(['run', process.execPath, '-e', 'process.kill(process.pid, "SIGKILL")']).status).toBe(1);
    expect(run(['run', 'нет-такой-программы']).status).toBe(1);
  });

  it('run без файла и записи (как в CI): предупреждение, команда всё равно идёт', () => {
    const r = run(['run', ...PRINT], { CI: 'true' });
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('секреты не загружены');
    expect(JSON.parse(r.stdout)).toMatchObject({ CI: 'true' });
  });

  it('run с файлом .dev.vars: связка не нужна, значения из файла в окружение не попадают', () => {
    writeFileSync(file, VARS);
    const r = run(['run', ...PRINT]);
    expect(r).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(r.stdout)).not.toHaveProperty('OWNER_PASSWORD');
  });

  it('run --clean внутри загруженного запуска: только секреты и нужное для работы', () => {
    const outer = { DEV_VARS_LOADED: '1', DEV_VARS_NAMES: 'OWNER_PASSWORD', OWNER_PASSWORD: 'p', AWS_TOKEN: 'чужое' };
    const env = JSON.parse(run(['run', '--clean', ...PRINT], outer).stdout);
    expect(env).toMatchObject({ OWNER_PASSWORD: 'p', DEV_VARS_LOADED: '1' });
    expect(env).toHaveProperty('PATH');
    expect(env).not.toHaveProperty('AWS_TOKEN');
    expect(JSON.parse(run(['run', ...PRINT], outer).stdout)).toHaveProperty('AWS_TOKEN');
  });

  it('restore не перезаписывает существующий .dev.vars', () => {
    writeFileSync(file, VARS);
    expect(run(['restore'])).toMatchObject({ status: 1, stderr: expect.stringContaining('уже есть') });
    expect(readFileSync(file, 'utf8')).toBe(VARS);
  });
});

// Связка ключей есть только в macOS: в CI (Linux) эти тесты пропускаются.
describe.runIf(process.platform === 'darwin')('dev-vars: связка ключей (подставная)', () => {
  /** Программа с Touch ID: get отдаёт запись, set сохраняет stdin. */
  const store = () => join(dir, 'store');
  const touchid = () => `if [ "$1" = get ]; then cat '${store()}'; else cat > '${store()}'; fi`;

  it('save: собирает программу, пишет в связку, значения не печатает', () => {
    writeFileSync(file, VARS);
    program(join(dir, 'helper-src'), touchid());
    program(join(dir, 'bin/swiftc'), `cp '${join(dir, 'helper-src')}' "$4"`);
    program(join(dir, 'bin/codesign'), 'exit 0');
    const r = run(['save']);
    expect(r).toMatchObject({ status: 0, stderr: '' });
    expect(readFileSync(store(), 'utf8')).toBe(VARS);
    expect(r.stdout).toContain('OWNER_PASSWORD, BOT');
    expect(r.stdout).not.toContain('pa ss');
  });

  it('save: нет файла, пустой файл, программа не собралась — код 1', () => {
    expect(run(['save'])).toMatchObject({ status: 1, stderr: expect.stringContaining('Нет файла') });
    writeFileSync(file, '# пусто\n');
    expect(run(['save'])).toMatchObject({ status: 1, stderr: expect.stringContaining('ни одной строки') });
    writeFileSync(file, VARS);
    expect(run(['save'])).toMatchObject({ status: 1, stderr: expect.stringContaining('Не собралась') });
  });

  it('run: значения из связки — в окружении команды, кавычки сняты', () => {
    writeFileSync(store(), VARS);
    program(helper, touchid());
    expect(JSON.parse(run(['run', ...PRINT]).stdout)).toMatchObject({
      OWNER_PASSWORD: 'pa ss=1',
      BOT: 'x',
      DEV_VARS_LOADED: '1',
      DEV_VARS_NAMES: 'OWNER_PASSWORD,BOT',
      CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
    });
  });

  it('restore: файл из связки с правами 600; отпечаток не дан — файла нет', () => {
    program(helper, 'exit 1');
    expect(run(['restore']).status).toBe(1);
    expect(existsSync(file)).toBe(false);
    writeFileSync(store(), VARS);
    program(helper, touchid());
    expect(run(['restore']).status).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(VARS);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
});
