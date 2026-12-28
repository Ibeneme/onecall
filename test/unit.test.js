import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, test } from 'node:test';
import { io } from 'socket.io-client';
import { buildPage } from '../scripts/build-webview.js';
import { makePlan, writeFiles } from '../bin/onecall.js';
import { coturn, createOneCall } from '../src/server.js';

const open = new Set();
afterEach(() => { for (const socket of open) socket.disconnect(); open.clear(); });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function setup(t, options = {}) {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const saved = [];
  const history = [];
  const onecall = createOneCall({
    server, callsPerMinute: 1000,
    authenticate: async (token) => token.startsWith('ok:') && token.slice(3),
    saveMessage: async (m) => { saved.push(m); },
    saveCall: (c) => { history.push(c); },
    ...options,
  });
  t.after(() => onecall.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  return { onecall, saved, history, join: (user, resume) => connect(url, { v: 1, token: `ok:${user}`, resume }), url };
}

async function connect(url, auth) {
  const socket = io(url, { path: '/onecall', auth, transports: ['websocket'], forceNew: true, reconnection: false });
  open.add(socket);
  const queue = [];
  const waiting = [];
  socket.onAny((event, data) => {
    const i = waiting.findIndex((w) => w.event === event);
    if (i < 0) queue.push({ event, data }); else waiting.splice(i, 1)[0].resolve(data);
  });
  const next = (event) => {
    const i = queue.findIndex((m) => m.event === event);
    return i < 0 ? new Promise((resolve) => waiting.push({ event, resolve })) : Promise.resolve(queue.splice(i, 1)[0].data);
  };
  await new Promise((resolve, reject) => { socket.once('ready', resolve); socket.once('connect_error', reject); });
  return { socket, next, queue, ask: (event, data) => socket.timeout(2000).emitWithAck(event, data), send: (event, data) => socket.emit(event, data) };
}

async function answered(a, b, to = 'b') {
  const { callId } = await a.ask('call', { to });
  await b.next('incoming');
  await b.ask('accept', { callId });
  await Promise.all([a.next('accepted'), b.next('accepted')]);
  return callId;
}

test('refuses bad tokens and unknown protocol versions', async (t) => {
  const { url } = await setup(t);
  await assert.rejects(connect(url, { v: 1, token: 'bad' }), { data: { code: 'unauthorized' } });
  await assert.rejects(connect(url, { v: 1 }), { data: { code: 'unauthorized' } });
  await assert.rejects(connect(url, { v: 9, token: 'ok:a' }), { data: { code: 'unsupported_version' } });
});

test('100 calls connect, end and leave no server state', async (t) => {
  const { join, onecall, history } = await setup(t);
  const [a, b] = await Promise.all([join('a'), join('b')]);
  for (let i = 0; i < 100; i++) {
    const callId = await answered(a, b);
    a.send('signal', { callId, data: { offer: 'x' } });
    assert.deepEqual(await b.next('signal'), { callId, data: { offer: 'x' } });
    await a.ask('end', { callId });
    await Promise.all([a.next('ended'), b.next('ended')]);
  }
  assert.deepEqual(onecall.stats(), { connections: 2, calls: 0, busy: 0 });
  assert.equal(history.length, 100);
  assert.ok(history[0].answeredAt && history[0].reason === 'hangup');
});

test('strangers cannot touch a call or listen to its signals', async (t) => {
  const { join, onecall } = await setup(t);
  const [a, b, c] = await Promise.all([join('a'), join('b'), join('c')]);
  assert.equal((await a.ask('call', { to: 'nobody' })).error, 'offline');
  assert.equal((await a.ask('call', { to: 'a' })).error, 'invalid_user');
  assert.equal((await a.ask('call', null)).error, 'invalid_user');
  const { callId } = await a.ask('call', { to: 'b' });
  assert.equal((await c.ask('call', { to: 'b' })).error, 'busy');
  assert.equal((await a.ask('call', { to: 'c' })).error, 'in_call');
  assert.equal((await c.ask('accept', { callId })).error, 'call_not_found');
  assert.equal((await a.ask('accept', { callId })).error, 'call_not_found');
  await c.ask('end', { callId });
  assert.equal(onecall.stats().calls, 1);
  await b.ask('accept', { callId });
  await c.ask('signal', { callId, data: { restart: true } });
  await b.ask('end', { callId });
  assert.equal([...a.queue, ...b.queue].filter((m) => m.event === 'signal').length, 0);
  const late = await join('c', callId);
  assert.equal((await late.next('ended')).reason, 'connection_lost');
});

test('reject, cancel and no answer are told apart', async (t) => {
  const { join, history } = await setup(t, { ringSeconds: 0.1 });
  const [a, b] = await Promise.all([join('a'), join('b')]);
  await b.ask('end', await a.ask('call', { to: 'b' }));
  await a.ask('end', await a.ask('call', { to: 'b' }));
  await a.ask('call', { to: 'b' });
  await sleep(200);
  assert.deepEqual(history.map((c) => c.reason), ['rejected', 'cancelled', 'no_answer']);
});

test('only one of two devices can answer', async (t) => {
  const { join } = await setup(t);
  const [a, phone, laptop] = await Promise.all([join('a'), join('b'), join('b')]);
  const { callId } = await a.ask('call', { to: 'b' });
  const replies = await Promise.all([phone.ask('accept', { callId }), laptop.ask('accept', { callId })]);
  assert.equal(replies.filter((r) => r.error === 'call_not_found').length, 1);
  const loser = replies[0].error ? phone : laptop;
  assert.equal((await loser.next('ended')).reason, 'answered_elsewhere');
  assert.equal(loser.queue.filter((m) => m.event === 'accepted').length, 0);
});

test('canContact blocks calls, messages and receipts', async (t) => {
  const { join, saved, onecall } = await setup(t, { canContact: async (from, to) => !(from === 'a' && to === 'b') });
  const [a, b] = await Promise.all([join('a'), join('b')]);
  assert.equal((await a.ask('call', { to: 'b' })).error, 'not_allowed');
  assert.equal((await a.ask('message', { to: 'b', text: 'hi', clientId: '1' })).error, 'not_allowed');
  assert.equal((await a.ask('read', { from: 'b' })).error, 'not_allowed');
  assert.deepEqual([saved.length, onecall.stats().calls], [0, 0]);
  assert.ok((await b.ask('call', { to: 'a' })).callId);
});

test('a call survives a short drop and ends after a long one', async (t) => {
  const { join, onecall } = await setup(t, { graceSeconds: 0.3 });
  const a = await join('a');
  let b = await join('b');
  const callId = await answered(a, b);
  b.socket.disconnect();
  b = await join('b', callId);
  await b.next('accepted');
  await sleep(500);
  assert.equal(onecall.stats().calls, 1);
  b.socket.disconnect();
  assert.equal((await a.next('ended')).reason, 'connection_lost');
});

test('a user who reconnects while ringing rings again', async (t) => {
  const { join } = await setup(t);
  const [a, b] = await Promise.all([join('a'), join('b')]);
  const { callId } = await a.ask('call', { to: 'b' });
  b.socket.disconnect();
  assert.equal((await (await join('b')).next('incoming')).callId, callId);
});

test('messages are ordered, checked, limited and saved once', async (t) => {
  let delay = 30;
  const saved = [];
  const { join } = await setup(t, {
    messagesPerMinute: 4,
    saveMessage: async (m) => { await sleep((delay -= 15)); saved.push(m); },
    loadMessages: ({ user, with: peer, before }) => { assert.deepEqual([user, peer], ['b', 'a']); return saved.filter((m) => m.at < before); },
  });
  const [a, b, a2] = await Promise.all([join('a'), join('b'), join('a')]);
  assert.equal((await a.ask('message', { to: 'b', text: ' ', clientId: '0' })).error, 'invalid_text');
  assert.equal((await a.ask('message', { to: 'b', text: 'x', clientId: 'a:b' })).error, 'invalid_client_id');
  const send = (text, clientId) => a.ask('message', { to: 'b', text, clientId });
  const [one, , again] = await Promise.all([send('one', '1'), send('two', '2'), send('one', '1')]);
  assert.deepEqual(one, again);
  assert.equal((await b.next('message')).text, 'one');
  assert.equal((await b.next('message')).text, 'two');
  assert.equal((await a2.next('message')).text, 'one');
  assert.equal(saved.length, 2);
  assert.equal((await b.ask('history', { with: 'a' })).messages.length, 2);
  await b.ask('read', { from: 'a' });
  assert.equal((await a.next('read')).by, 'b');
  await send('three', '3');
  assert.equal((await send('four', '4')).error, 'rate_limited');
});

test('typing, unread counts and read receipts reach the right people', async (t) => {
  const { join } = await setup(t, { loadUnread: (user) => ({ [`from-${user}`]: 2 }) });
  const [a, b, b2, c] = await Promise.all([join('a'), join('b'), join('b'), join('c')]);
  await a.ask('typing', { to: 'b' });
  assert.deepEqual(await b.next('typing'), { from: 'a' });
  assert.deepEqual((await b.ask('unread', {})).unread, { 'from-b': 2 });
  await b.ask('read', { from: 'a' });
  for (const device of [a, b2]) {
    const { by, peer } = await device.next('read');
    assert.deepEqual([by, peer], ['b', 'a']);
  }
  assert.equal(c.queue.filter((m) => m.event !== 'ready').length, 0);
});

test('presence follows watched users, and respects canContact', async (t) => {
  const { join } = await setup(t, { canContact: (from, to) => to !== 'hidden' });
  const [a, hidden] = await Promise.all([join('a'), join('hidden')]);
  assert.deepEqual((await a.ask('watch', { users: ['b', 'hidden'] })).online, { b: false });
  const b = await join('b');
  assert.deepEqual(await a.next('presence'), { user: 'b', online: true });
  b.socket.disconnect();
  hidden.socket.disconnect();
  assert.deepEqual(await a.next('presence'), { user: 'b', online: false });
  await a.ask('watch', { users: [] });
  await join('b');
  await sleep(50);
  assert.equal(a.queue.filter((m) => m.event === 'presence').length, 0);
  assert.equal((await a.ask('watch', { users: 'b' })).error, 'invalid_user');
});

test('a message that failed to save can be sent again', async (t) => {
  let broken = true;
  t.mock.method(console, 'error', () => {});
  const { join } = await setup(t, { saveMessage: async () => { if (broken) throw new Error('db down'); } });
  const [a] = await Promise.all([join('a'), join('b')]);
  const send = () => a.ask('message', { to: 'b', text: 'hi', clientId: '1' });
  assert.equal((await send()).error, 'server_error');
  broken = false;
  assert.equal((await send()).message.text, 'hi');
});

test('coturn passwords expire and belong to one user', () => {
  const [server] = coturn({ urls: 'turn:x', secret: 's', hours: 1 })('ada');
  const [expires, user] = server.username.split(':');
  assert.equal(user, 'ada');
  assert.ok(Math.abs(expires - Date.now() / 1000 - 3600) < 5);
  assert.equal(server.credential.length, 28);
});

test('the WebView page matches media.js', () => {
  assert.equal(readFileSync('src/webview.generated.js', 'utf8'), buildPage(), 'Run: npm run build');
});

test('init plans the right changes and never overwrites', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'onecall-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const pkg = (dependencies) => writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies }));
  assert.throws(() => makePlan(dir), /No package.json/);
  pkg({ react: '1' });
  assert.equal(makePlan(dir).files[0].to, 'OneCallScreen.jsx');
  pkg({});
  writeFileSync(join(dir, 'onecall-server.mjs'), 'mine');
  writeFileSync(join(dir, 'yarn.lock'), '');
  const plan = makePlan(dir);
  assert.deepEqual(plan.commands[0].slice(0, 2), ['yarn', 'add']);
  writeFiles(dir, plan.files);
  assert.equal(readFileSync(join(dir, 'onecall-server.mjs'), 'utf8'), 'mine');
  assert.ok(existsSync(join(dir, 'onecall.env.example')));
});

test('init adds microphone permissions once, and keeps existing settings', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'onecall-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const write = (file, text) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); };
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  const edits = () => makePlan(dir).files.filter((f) => f.action === 'edit').length;

  write('package.json', '{"dependencies":{"react":"1","react-native":"1","expo":"1"}}');
  write('app.json', '{"expo":{"name":"x","android":{"permissions":["CAMERA"]}}}');
  writeFiles(dir, makePlan(dir).files);
  const { expo } = JSON.parse(read('app.json'));
  assert.equal(expo.name, 'x');
  assert.equal(expo.android.permissions.length, 4);
  assert.ok(expo.ios.infoPlist.NSMicrophoneUsageDescription && expo.ios.infoPlist.NSCameraUsageDescription);
  assert.equal(edits(), 0);
  assert.ok(existsSync(join(dir, 'tailwind.config.js')) && existsSync(join(dir, 'metro.config.js')));
  write('package.json', '{"dependencies":{"react":"1","react-native":"1","expo":"1","nativewind":"4"}}');
  assert.ok(!makePlan(dir).files.some((f) => f.to === 'tailwind.config.js'));

  write('package.json', '{"dependencies":{"react":"1","react-native":"1"}}');
  const manifest = 'android/app/src/main/AndroidManifest.xml';
  write(manifest, '<manifest xmlns:android="x">\n  <application/>\n</manifest>');
  write('ios/App/Info.plist', '<plist version="1.0">\n<dict>\n\t<key>A</key>\n\t<dict>\n\t</dict>\n</dict>\n</plist>\n');
  assert.equal(edits(), 2);
  writeFiles(dir, makePlan(dir).files);
  assert.match(read(manifest), /RECORD_AUDIO[^]*MODIFY_AUDIO_SETTINGS[^]*<application/);
  assert.match(read('ios/App/Info.plist'), /<\/dict>\n\t<key>NSMicrophoneUsageDescription[^]*NSCameraUsageDescription[^]*<\/dict>\n<\/plist>/);
  assert.equal(edits(), 0);
});

test('the server template starts, and refuses everyone without dev auth', async (t) => {
  await Promise.all([['1', 38471], ['', 38472]].map(async ([dev, port]) => {
    const child = spawn(process.execPath, ['templates/onecall-server.mjs'], { env: { ...process.env, PORT: port, ONECALL_DEV_AUTH: dev } });
    t.after(() => child.kill());
    await once(child.stdout, 'data');
    const url = `http://127.0.0.1:${port}`;
    if (!dev) return assert.rejects(connect(url, { v: 1, token: 'a' }), { data: { code: 'unauthorized' } });
    const [a, b] = await Promise.all(['a', 'b'].map((token) => connect(url, { v: 1, token })));
    await a.ask('message', { to: 'b', text: 'hi', clientId: '1' });
    assert.equal((await b.ask('history', { with: 'a' })).messages[0].text, 'hi');
    assert.deepEqual((await b.ask('unread', {})).unread, { a: 1 });
    await b.ask('read', { from: 'a' });
    assert.deepEqual((await b.ask('unread', {})).unread, {});
    a.socket.disconnect(); b.socket.disconnect();
  }));
});

test('onecall does not keep a closed server running', async (t) => {
  const code = `import { createServer } from 'node:http'; import { createOneCall } from './src/server.js';
    const server = createServer().listen(0, () => { createOneCall({ server, authenticate() {}, saveMessage() {} }); server.close(); });`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code]);
  t.after(() => child.kill());
  const [exit] = await Promise.race([once(child, 'exit'), sleep(5000).then(() => ['still running'])]);
  assert.equal(exit, 0);
});
