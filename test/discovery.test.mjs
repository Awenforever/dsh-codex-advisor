import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCodexArgv } from '../lib/manager.mjs';

// Inject a tiny virtual filesystem so discovery can be verified for every
// platform on any CI runner (Linux, macOS and Windows).
function resolver(files, options = {}) {
  const stats = options.stats ?? {};
  const platform = options.platform ?? 'linux';
  const sep = platform === 'win32' ? '\\' : '/';
  return (config) => resolveCodexArgv(config, {
    platform,
    env: options.env ?? { PATH: '/usr/local/bin:/usr/bin', HOME: '/home/u' },
    existsSync: (p) => Object.prototype.hasOwnProperty.call(files, p)
      || Object.keys(files).some((k) => k.startsWith(p + sep)),
    readdirSync: (dir) => Object.keys(files)
      .filter((p) => p.startsWith(dir + sep) && p.slice(dir.length + 1).split(sep).length === 2)
      .map((p) => p.slice(dir.length + 1).split(sep)[0]),
    statSync: (p) => ({ mtimeMs: stats[p] ?? 0 }),
    resolvePackage: options.resolvePackage ?? (() => files['__npm__'] ?? null),
  });
}

test('Linux and macOS discover `codex` on PATH (no .exe suffix)', () => {
  const files = { '/usr/local/bin/codex': true };
  for (const platform of ['linux', 'darwin']) {
    const argv = resolver(files, { platform })({});
    assert.deepEqual(argv, ['/usr/local/bin/codex', 'app-server', '--stdio']);
  }
});

test('Unix discovery never consumes Windows-only LOCALAPPDATA layouts', () => {
  const files = {
    '/usr/bin/codex': true,
    '/home/u/OpenAI/Codex/bin/abc/codex.exe': true,
  };
  const argv = resolver(files, { platform: 'linux', env: { PATH: '/usr/bin', LOCALAPPDATA: '/home/u' } })({});
  assert.deepEqual(argv, ['/usr/bin/codex', 'app-server', '--stdio']);
});

test('Unix PATH entries are split on colon and empty entries are ignored', () => {
  const files = { '/opt/tools/bin/codex': true };
  const argv = resolver(files, { platform: 'darwin', env: { PATH: ':/nowhere::/opt/tools/bin:' } })({});
  assert.deepEqual(argv, ['/opt/tools/bin/codex', 'app-server', '--stdio']);
});

test('Windows still prefers the newest native install under LOCALAPPDATA', () => {
  const files = {
    'C:\\Users\\u\\AppData\\Local\\OpenAI\\Codex\\bin\\old\\codex.exe': true,
    'C:\\Users\\u\\AppData\\Local\\OpenAI\\Codex\\bin\\new\\codex.exe': true,
    'C:\\Tools\\codex.exe': true,
  };
  const argv = resolver(files, {
    platform: 'win32',
    env: { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local', PATH: 'C:\\Tools' },
    stats: {
      'C:\\Users\\u\\AppData\\Local\\OpenAI\\Codex\\bin\\old\\codex.exe': 1,
      'C:\\Users\\u\\AppData\\Local\\OpenAI\\Codex\\bin\\new\\codex.exe': 2,
    },
  })({ codexArgs: ['--flag'] });
  assert.deepEqual(argv, ['C:\\Users\\u\\AppData\\Local\\OpenAI\\Codex\\bin\\new\\codex.exe', 'app-server', '--stdio', '--flag']);
});

test('Windows falls back to codex.exe on PATH (semicolon-delimited)', () => {
  const files = { 'D:\\bin\\codex.exe': true };
  const argv = resolver(files, { platform: 'win32', env: { PATH: 'C:\\Windows;D:\\bin' } })({});
  assert.deepEqual(argv, ['D:\\bin\\codex.exe', 'app-server', '--stdio']);
});

test('explicit codexCommand and codexArgv keep priority on every platform', () => {
  const files = { '/usr/bin/codex': true };
  assert.deepEqual(
    resolver(files, { platform: 'linux' })({ codexCommand: '/my/codex', codexArgs: ['--x'] }),
    ['/my/codex', 'app-server', '--stdio', '--x'],
  );
  assert.deepEqual(
    resolver(files, { platform: 'linux' })({ codexArgv: ['node', 'fake.mjs'] }),
    ['node', 'fake.mjs'],
  );
});

test('the npm @openai/codex bin is the last resort and a miss names CODEX_NOT_FOUND', () => {
  const viaNpm = resolver({ __npm__: '/pkg/node_modules/@openai/codex/bin/codex.js' }, {
    platform: 'linux',
    env: { PATH: '/empty' },
  })({});
  assert.deepEqual(viaNpm, ['/pkg/node_modules/@openai/codex/bin/codex.js', 'app-server', '--stdio']);

  const missing = resolver({}, { platform: 'linux', env: { PATH: '/a:/b' }, resolvePackage: () => null });
  assert.throws(() => missing({}), (err) => err.code === 'CODEX_NOT_FOUND' && Array.isArray(err.details.searched));
});
