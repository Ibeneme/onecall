// Puts src/media.js into a small HTML page for the React Native WebView. Run after changing media.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = (file) => fileURLToPath(new URL(`../src/${file}`, import.meta.url));

export function buildPage() {
  const media = readFileSync(src('media.js'), 'utf8').replaceAll('export function', 'function');
  const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<style>
  body { margin: 0; background: #111827; overflow: hidden; }
  video { position: fixed; object-fit: cover; display: none; }
  video.on { display: block; }
  #peer { inset: 0; width: 100%; height: 100%; }
  #me { right: 10px; bottom: 10px; width: 28%; border-radius: 8px; transform: scaleX(-1); }
</style>
<video id="peer" aria-label="Their video" autoplay muted playsinline></video><video id="me" aria-label="Your video" autoplay muted playsinline></video>
<script>
${media}
const calls = new Map();
const rings = new Map();
const [peer, me] = document.querySelectorAll('video');
const show = (video, on) => video.classList.toggle('on', on);
const clear = () => { for (const video of [peer, me]) { show(video, false); video.srcObject = null; } };
const plain = (error) => error && { name: error.name, message: error.message, code: error.code };
const tell = (id, event, data) => window.ReactNativeWebView.postMessage(JSON.stringify({ id, event, data }));
window.onecall = {
  open(id, options) {
    const handlers = { send: (data) => tell(id, 'send', data) };
    for (const event of ['onConnected', 'onReconnecting']) handlers[event] = () => tell(id, event);
    handlers.onClosed = (error) => { calls.delete(id); clear(); tell(id, 'onClosed', plain(error)); };
    handlers.onCamera = ({ on, error }) => tell(id, 'onCamera', { on, error: plain(error) });
    handlers.onPeerCamera = (on) => { show(peer, on); tell(id, 'onPeerCamera', on); };
    handlers.onLocalStream = (stream) => { me.srcObject = stream; show(me, Boolean(stream)); };
    handlers.onRemoteStream = (stream) => { peer.srcObject = stream; };
    try { calls.set(id, openMedia({ ...options, ...handlers })); } catch (error) { handlers.onClosed(error); }
  },
  call(id, method, value) { calls.get(id)?.[method](value); },
  close(id) { calls.get(id)?.close(); calls.delete(id); clear(); },
  ring(id, incoming) { rings.set(id, ring(incoming)); },
  stopRing(id) { rings.get(id)?.(); rings.delete(id); },
};
tell(0, 'loaded');
</script>`;
  return `// Generated from media.js by scripts/build-webview.js. Do not edit.\nexport default ${JSON.stringify(page)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(src('webview.generated.js'), buildPage());
