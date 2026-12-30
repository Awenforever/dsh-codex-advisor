import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { createInterface } from 'node:readline';
import { JsonRpcClient } from '../lib/jsonrpc.mjs';

// The client unrefs its per-request timeout so it never keeps DSH alive. The
// timeout/abort tests need an active handle of their own on Node 22, otherwise
// the test process can observe an empty event loop before the timer fires.
const keepAlive = setInterval(() => {}, 1000);
test.after(() => clearInterval(keepAlive));

function harness({ onServerRequest } = {}) {
  const toClient = new PassThrough();
  const fromClient = new PassThrough();
  const notifications = [];
  const rl = createInterface({ input: fromClient, crlfDelay: Infinity });
  const lines = [];
  rl.on('line', (line) => {
    const text = line.trim();
    if (!text) return;
    const message = JSON.parse(text);
    lines.push(message);
  });
  const client = new JsonRpcClient({
    stdin: fromClient,
    stdout: toClient,
    onNotification: (method, params) => notifications.push({ method, params }),
    onServerRequest: onServerRequest ?? ((method) => ({ handled: method })),
  });
  const nextLine = () => new Promise((resolve) => {
    if (lines.length > 0) { resolve(lines.shift()); return; }
    const handler = (message) => resolve(message);
    const poll = setInterval(() => {
      if (lines.length > 0) {
        clearInterval(poll);
        resolve(lines.shift());
      }
    }, 5);
    poll.unref?.();
  });
  const writeToClient = (message) => toClient.write(JSON.stringify(message) + '\n');
  return { client, writeToClient, notifications, nextLine };
}

test('request resolves with the matching id and ignores notifications', async () => {
  const { client, writeToClient, notifications, nextLine } = harness();
  const pending = client.request('ping', { value: 1 }, { timeoutMs: 1000 });
  const sent = await nextLine();
  assert.equal(sent.method, 'ping');
  assert.equal(sent.params.value, 1);
  writeToClient({ id: sent.id, result: { pong: 1 } });
  writeToClient({ method: 'note', params: { value: 2 } });
  assert.deepEqual(await pending, { pong: 1 });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].method, 'note');
  client.close();
});

test('rpc error rejects with code and data', async () => {
  const { client, writeToClient, nextLine } = harness();
  const pending = client.request('boom', {}, { timeoutMs: 1000 });
  const sent = await nextLine();
  writeToClient({ id: sent.id, error: { code: -32600, message: 'nope' } });
  await assert.rejects(pending, (err) => err.code === -32600 && /nope/.test(err.message));
  client.close();
});

test('server request receives a result frame', async () => {
  const { client, writeToClient, nextLine } = harness();
  writeToClient({ id: 900, method: 'approval', params: { reason: 'x' } });
  const response = await nextLine();
  assert.equal(response.id, 900);
  assert.deepEqual(response.result, { handled: 'approval' });
  client.close();
});

test('timeout rejects with TIMEOUT', async () => {
  const { client } = harness();
  await assert.rejects(client.request('slow', {}, { timeoutMs: 30 }), (err) => err.code === 'TIMEOUT');
  client.close();
});

test('abort rejects with ABORTED and removes the pending request', async () => {
  const { client } = harness();
  const controller = new AbortController();
  const pending = client.request('slow', {}, { timeoutMs: 5000, signal: controller.signal });
  const assertion = assert.rejects(pending, (err) => err.code === 'ABORTED');
  controller.abort();
  await assertion;
  assert.equal(client.pending.size, 0);
  client.close();
});

function epipeError() {
  return Object.assign(new Error('write EPIPE'), { code: 'EPIPE', errno: -4047, syscall: 'write' });
}

test('stdin EPIPE after write rejects the pending request without an uncaught exception', async () => {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const logs = [];
  stdin.on('data', () => {});
  const client = new JsonRpcClient({
    stdin,
    stdout,
    onLog: (level, data) => logs.push({ level, ...data }),
    onTransportError: (err) => logs.push({ level: 'owner', event: 'transport-notified', code: err?.code ?? null }),
  });
  const pending = client.request('turn/start', { threadId: 't' }, { timeoutMs: 5000 });
  // The peer closing its pipe surfaces as an asynchronous 'error' event on stdin
  // (the 2026-12-29 host crash path), not as a throw from write().
  stdin.destroy(epipeError());
  await assert.rejects(pending, (err) => err.name === 'JsonRpcError' && err.code === 'EPIPE' && /write EPIPE/.test(err.message));
  assert.equal(client.closed, true);
  assert.equal(client.pending.size, 0);
  assert.ok(logs.some((entry) => entry.event === 'json-rpc-transport-error' && entry.code === 'EPIPE'));
  assert.ok(logs.some((entry) => entry.event === 'transport-notified' && entry.code === 'EPIPE'));
  await assert.rejects(client.request('ping', {}, { timeoutMs: 100 }), (err) => err.code === 'CLOSED');
});

test('request on an already-destroyed stdin rejects with STREAM_CLOSED instead of hanging', async () => {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  stdin.on('data', () => {});
  const client = new JsonRpcClient({ stdin, stdout });
  stdin.destroy();
  await assert.rejects(client.request('ping', {}, { timeoutMs: 5000 }), (err) => err.code === 'STREAM_CLOSED');
  assert.equal(client.closed, true);
  assert.equal(client.pending.size, 0);
});

test('stdout error rejects pending requests and notifies the owner', async () => {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  stdin.on('data', () => {});
  let notified = null;
  const client = new JsonRpcClient({ stdin, stdout, onTransportError: (err) => { notified = err; } });
  const pending = client.request('thread/list', {}, { timeoutMs: 5000 });
  stdout.destroy(epipeError());
  await assert.rejects(pending, (err) => err.code === 'EPIPE');
  assert.equal(client.closed, true);
  assert.equal(notified?.code, 'EPIPE');
});

test('notify after close only logs and does not throw', () => {
  const logs = [];
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  stdin.on('data', () => {});
  const client = new JsonRpcClient({ stdin, stdout, onLog: (level, data) => logs.push({ level, ...data }) });
  client.close();
  assert.doesNotThrow(() => client.notify('initialized'));
  assert.ok(logs.some((entry) => entry.event === 'json-rpc-notify-failed' && entry.code === 'CLOSED'));
});
