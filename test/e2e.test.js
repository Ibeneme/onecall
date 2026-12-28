// Real calls between two Chrome windows, using the demo app. Needs Google Chrome.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import webviewPage from '../src/webview.generated.js';

const CALLS = Number(process.env.CALLS ?? 100);

test(`${CALLS} calls clean up after themselves`, async (t) => {
  process.env.CALLS_PER_MINUTE = '1000';
  const vite = await createServer({ root: fileURLToPath(new URL('../demo', import.meta.url)), logLevel: 'error' });
  await vite.listen();
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  t.after(async () => { await browser.close(); await vite.close(); }); // open pages keep the server alive

  const open = async (user) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('pageerror', (error) => assert.fail(error));
    await page.addInitScript(() => {
      const pcs = [], tracks = [];
      const Native = RTCPeerConnection;
      window.RTCPeerConnection = class extends Native {
        constructor(...args) { super(...args); pcs.push(new WeakRef(this)); }
      };
      const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        const stream = await gum(c);
        stream.getTracks().forEach((x) => tracks.push(new WeakRef(x)));
        return stream;
      };
      const sockets = [], NativeSocket = WebSocket;
      window.WebSocket = class extends NativeSocket {
        constructor(...args) { super(...args); sockets.push(new WeakRef(this)); }
      };
      window.dropSocket = () => sockets.map((r) => r.deref())
        .filter((s) => s?.readyState === 1 && s.url.includes('/onecall')).map((s) => s.close()).length;
      // Packets of audio received on the open connection.
      window.heard = async () => {
        const pc = pcs.map((r) => r.deref()).findLast((p) => p && p.connectionState !== 'closed');
        let packets = 0;
        (await pc.getStats()).forEach((s) => { if (s.type === 'inbound-rtp' && s.kind === 'audio') packets += s.packetsReceived; });
        return packets;
      };
      window.tones = 0;
      const { createOscillator } = AudioContext.prototype;
      AudioContext.prototype.createOscillator = function () { window.tones++; return createOscillator.call(this); };
      window.open_ = () => ({
        made: pcs.length,
        connections: pcs.filter((r) => r.deref() && r.deref().connectionState !== 'closed').length,
        mics: tracks.filter((r) => r.deref()?.readyState === 'live').length,
      });
    });
    await page.goto(`${vite.resolvedUrls.local[0]}?user=${user}`);
    await page.getByText('Status: online').waitFor();
    const cdp = await context.newCDPSession(page);
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6;
    };
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    return { page, heap, click, state: () => page.evaluate(() => window.open_()) };
  };
  const [ada, ben] = await Promise.all([open('ada'), open('ben')]);
  await ada.page.getByLabel('User').fill('ben');

  await ada.page.getByLabel('Message', { exact: true }).fill('Hello');
  await ada.click('Send');
  await ben.page.getByRole('listitem').filter({ hasText: 'adaHello' }).waitFor();

  await ada.page.getByText('ben is online').waitFor();
  await ben.page.getByRole('button', { name: 'ada 1 unread' }).click();
  await ada.page.getByText('Read', { exact: true }).waitFor();
  await ben.page.getByLabel('Message', { exact: true }).pressSequentially('hi');
  await ada.page.getByText('ben is typing').waitFor();

  // A video call: both pictures arrive, and turning a camera off removes it and stops the camera.
  const playing = (p, name) => p.page.getByLabel(name).evaluate((v) => new Promise((resolve) => { v.requestVideoFrameCallback(() => resolve(v.videoWidth > 0)); }));
  await ada.click('Video call');
  await ben.page.getByText('Video call from ada').waitFor();
  for (const p of [ada, ben]) await p.page.waitForFunction(() => window.tones > 0); // both hear ringing
  await ben.click('Accept');
  assert.ok(await playing(ada, "ben's video") && await playing(ben, "ada's video") && await playing(ada, 'Your video'));
  if (process.env.SHOT) await ada.page.screenshot({ path: process.env.SHOT });
  await ben.click('Camera');
  await ada.page.getByLabel("ben's video").waitFor({ state: 'detached' });
  assert.equal((await ben.state()).mics, 1); // only the microphone is still live
  await ben.click('Camera');
  assert.ok(await playing(ada, "ben's video"));
  await ada.click('Hang up');
  await Promise.all([ada, ben].map((p) => p.page.getByText('Status: online').waitFor()));

  let before;
  const times = [];
  for (let i = 0; i < CALLS; i++) {
    if (i === Math.floor(CALLS / 10)) before = await Promise.all([ada.heap(), ben.heap()]); // after warm-up
    await ada.click('Call');
    await ben.page.getByRole('button', { name: 'Accept' }).waitFor();
    const start = performance.now();
    await ben.click('Accept');
    await Promise.all([ada, ben].map((p) => p.page.getByText(': connected').waitFor()));
    times.push(performance.now() - start);
    if (i === 0) {
      assert.deepEqual((await ada.state()).mics, 1);
      await ada.click('Mute');
      await ada.page.locator('button[aria-pressed=true]').waitFor();
      // Lose the signalling connection mid-call: the audio must carry on, and hanging up must still work.
      assert.equal(await ada.page.evaluate(() => window.dropSocket()), 1);
      await ada.page.waitForTimeout(3000);
      for (const p of [ada, ben]) {
        await p.page.getByText(': connected').waitFor();
        const before = await p.page.evaluate(() => window.heard());
        await p.page.waitForTimeout(1000);
        const packets = await p.page.evaluate(() => window.heard()) - before;
        assert.ok(packets > 20, `only ${packets} audio packets in a second`);
      }
    }
    await (i % 2 ? ada : ben).click('Hang up');
    await Promise.all([ada, ben].map((p) => p.page.getByText('Status: online').waitFor()));
  }
  await ada.page.waitForTimeout(1000);

  const after = await Promise.all([ada.heap(), ben.heap()]);
  console.log(`first call: ${times[0].toFixed(0)} ms`);
  times.sort((x, y) => x - y);
  console.log(`accept to connected: median ${times[CALLS >> 1].toFixed(0)} ms, slowest ${times.at(-1).toFixed(0)} ms`);
  console.log('heap MB before/after:', before.map((n) => n.toFixed(1)), after.map((n) => n.toFixed(1)));
  for (const [i, p] of [ada, ben].entries()) {
    const { made, connections, mics } = await p.state();
    assert.ok(made >= CALLS);
    assert.deepEqual({ connections, mics }, { connections: 0, mics: 0 });
    assert.ok(after[i] - before[i] < 5, `heap grew ${after[i] - before[i]} MB`);
  }
});

test('the React Native WebView page makes a video call', async (t) => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  t.after(() => browser.close());
  const events = [];
  const phone = async (name) => {
    const page = await browser.newPage();
    page.on('pageerror', (error) => assert.fail(error));
    await page.route('https://localhost/', (route) => route.fulfill({ contentType: 'text/html', body: webviewPage }));
    await page.exposeFunction('toApp', (json) => {
      const { event, data } = JSON.parse(json);
      events.push(`${name} ${event}`);
      if (event === 'send') other[name]().evaluate((d) => window.onecall.call(1, 'signal', d), data);
    });
    await page.addInitScript(() => { window.ReactNativeWebView = { postMessage: (json) => window.toApp(json) }; });
    await page.goto('https://localhost/');
    return page;
  };
  const other = { ada: () => ben, ben: () => ada };
  const [ada, ben] = [await phone('ada'), await phone('ben')];
  await ada.evaluate(() => { window.onecall.ring(9, true); window.onecall.stopRing(9); });
  await ben.evaluate(() => window.onecall.open(1, { iceServers: [], caller: false, muted: false, video: false }));
  await ada.evaluate(() => window.onecall.open(1, { iceServers: [], caller: true, muted: false, video: true }));
  await ben.locator('#peer.on').evaluate((v) => new Promise((resolve) => { v.requestVideoFrameCallback(resolve); }));
  assert.equal(await ada.locator('#peer.on').count(), 0); // Ben answered with his camera off
  await ben.evaluate(() => window.onecall.call(1, 'setCamera', true));
  await ada.locator('#peer.on').evaluate((v) => new Promise((resolve) => { v.requestVideoFrameCallback(resolve); }));
  assert.ok(events.includes('ada onConnected') && events.includes('ben onConnected') && events.includes('ada onPeerCamera'));
  await ada.evaluate(() => window.onecall.close(1));
  assert.equal(await ada.locator('video.on').count(), 0);
});
