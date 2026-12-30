import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CodexAppServer } from '../lib/codex.mjs';
import { nodeSpawn } from '../lib/spawn.mjs';

const FAKE = fileURLToPath(new URL('./fake-app-server.mjs', import.meta.url));
const CWD = process.cwd();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeClient({ mode = 'normal', statePath, delayMs = 20 }) {
  return new CodexAppServer({
    spawn: nodeSpawn(),
    argv: [process.execPath, FAKE],
    cwd: CWD,
    env: {
      ...process.env,
      FAKE_CODEX_STATE: statePath,
      FAKE_CODEX_MODE: mode,
      FAKE_CODEX_TURN_DELAY_MS: String(delayMs),
    },
  });
}

test('thread survives a process restart and resumes with its history', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advisor-codex-'));
  const statePath = join(dir, 'fake-state.json');

  const first = makeClient({ statePath });
  await first.ensureStarted();
  const thread = await first.startThread({ cwd: CWD, sandbox: 'read-only' });
  assert.equal(thread.ephemeral, false);
  assert.ok(thread.id);
  const persisted = JSON.parse(readFileSync(statePath, 'utf8'));
  assert.equal(persisted.threads[thread.id].sandbox, 'read-only');
  const turn1 = await first.startTurn({ threadId: thread.id, text: 'hello' });
  const snapshot1 = await turn1.completion;
  assert.equal(snapshot1.status, 'completed');
  assert.match(snapshot1.answer, /pong:hello/);
  await first.close();

  const second = makeClient({ statePath });
  await second.ensureStarted();
  const resumed = await second.resumeThread(thread.id);
  assert.equal(resumed.id, thread.id);
  assert.equal(resumed.turns.length, 1);
  const turn2 = await second.startTurn({ threadId: thread.id, text: 'again' });
  const snapshot2 = await turn2.completion;
  assert.equal(snapshot2.status, 'completed');
  assert.match(snapshot2.answer, /history=1/);
  await second.close();
});

test('missing thread reports no rollout found', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advisor-codex-'));
  const client = makeClient({ statePath: join(dir, 'state.json') });
  await client.ensureStarted();
  await assert.rejects(client.resumeThread('does-not-exist'), (err) => /no rollout found/.test(err.message));
  await client.close();
});

test('a second writer on the same thread is rejected', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advisor-codex-'));
  const statePath = join(dir, 'state.json');
  const first = makeClient({ statePath });
  await first.ensureStarted();
  const thread = await first.startThread({ cwd: CWD, sandbox: 'read-only' });
  await first.resumeThread(thread.id);

  const second = makeClient({ statePath });
  await second.ensureStarted();
  await assert.rejects(second.resumeThread(thread.id), (err) => /active writer/.test(err.message));
  await second.close();
  await first.close();
});

test('turn/interrupt yields an interrupted turn', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advisor-codex-'));
  const client = makeClient({ mode: 'slow', statePath: join(dir, 'state.json') });
  await client.ensureStarted();
  const thread = await client.startThread({ cwd: CWD, sandbox: 'read-only' });
  const session = await client.startTurn({ threadId: thread.id, text: 'long' });
  await sleep(100);
  assert.equal(await session.interrupt(), true);
  const snapshot = await session.completion;
  assert.equal(snapshot.status, 'interrupted');
  await client.close();
});

test('approval requests are declined and surfaced on the turn', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advisor-codex-'));
  const client = makeClient({ mode: 'approval', statePath: join(dir, 'state.json') });
  await client.ensureStarted();
  const thread = await client.startThread({ cwd: CWD, sandbox: 'read-only' });
  const session = await client.startTurn({ threadId: thread.id, text: 'need approval' });
  const snapshot = await session.completion;
  assert.equal(snapshot.status, 'completed');
  assert.match(snapshot.answer, /approval=decline/);
  assert.ok(snapshot.declinedApprovals >= 1);
  await client.close();
});

test('turn/start carries model and reasoning effort', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advisor-codex-'));
  const client = makeClient({ statePath: join(dir, 'state.json') });
  await client.ensureStarted();
  const thread = await client.startThread({ cwd: CWD, sandbox: 'read-only' });
  const session = await client.startTurn({
    threadId: thread.id,
    text: 'model check',
    model: 'gpt-6-luna',
    effort: 'low',
  });
  const snapshot = await session.completion;
  assert.equal(snapshot.status, 'completed');
  const read = await client.readThread(thread.id);
  const turns = read?.thread?.turns ?? [];
  const last = turns.at(-1);
  assert.equal(last.model, 'gpt-6-luna');
  assert.equal(last.effort, 'low');
  await client.close();
});

test('a broken stdin pipe fails the active turn and the next call respawns the app-server', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advisor-codex-'));
  const statePath = join(dir, 'fake-state.json');
  const logs = [];
  const client = new CodexAppServer({
    spawn: nodeSpawn(),
    argv: [process.execPath, FAKE],
    cwd: CWD,
    env: { ...process.env, FAKE_CODEX_STATE: statePath, FAKE_CODEX_MODE: 'slow', FAKE_CODEX_TURN_DELAY_MS: '20' },
    logger: (level, data) => logs.push({ level, ...data }),
  });
  await client.ensureStarted();
  const oldPid = client.proc?.pid;
  const thread = await client.startThread({ cwd: CWD, sandbox: 'read-only' });
  const session = await client.startTurn({ threadId: thread.id, text: 'long' });
  assert.equal(session.status ?? null, null);
  // Simulate the pipe closing under a live request: EPIPE arrives as an
  // asynchronous 'error' event on stdin while the turn is still in flight.
  client.rpc.stdin.destroy(Object.assign(new Error('write EPIPE'), { code: 'EPIPE', errno: -4047, syscall: 'write' }));
  const snapshot = await session.completion;
  assert.equal(snapshot.status, 'failed');
  assert.equal(snapshot.error?.code, 'APP_SERVER_EXITED');
  assert.match(snapshot.error?.message ?? '', /transport failed: .*write EPIPE/);
  await sleep(100);
  assert.equal(client.state, 'exited');
  assert.equal(client.transportError?.code, 'EPIPE');
  assert.ok(logs.some((entry) => entry.event === 'codex-app-server-transport-error' && entry.code === 'EPIPE'));
  assert.ok(logs.some((entry) => entry.event === 'json-rpc-transport-error' && entry.code === 'EPIPE'));
  // Next call respawns a fresh app-server (same CodexAppServer object) and the
  // thread works again.
  await client.ensureStarted();
  assert.equal(client.state, 'ready');
  assert.notEqual(client.proc?.pid, oldPid);
  const thread2 = await client.startThread({ cwd: CWD, sandbox: 'read-only' });
  const turn2 = await client.startTurn({ threadId: thread2.id, text: 'again', model: 'gpt-6-luna', effort: 'low' });
  const snapshot2 = await turn2.completion;
  assert.equal(snapshot2.status, 'completed');
  assert.match(snapshot2.answer, /pong:again/);
  await client.close();
});
