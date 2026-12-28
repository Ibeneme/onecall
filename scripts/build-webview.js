// Puts src/audio.js into a small HTML page for the React Native WebView. Run after changing audio.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = (file) => fileURLToPath(new URL(`../src/${file}`, import.meta.url));

export function buildPage() {
  const audio = readFileSync(src('audio.js'), 'utf8').replace('export function', 'function');
  const page = `<!doctype html><meta charset="utf-8"><script>
${audio}
const calls = new Map();
const tell = (id, event, data) => window.ReactNativeWebView.postMessage(JSON.stringify({ id, event, data }));
window.onecall = {
  open(id, options) {
    const handlers = { send: (data) => tell(id, 'send', data) };
    for (const event of ['onConnected', 'onReconnecting']) handlers[event] = () => tell(id, event);
    handlers.onClosed = ({ name, message, code }) => { calls.delete(id); tell(id, 'onClosed', { name, message, code }); };
    try { calls.set(id, openAudio({ ...options, ...handlers })); } catch (error) { handlers.onClosed(error); }
  },
  call(id, method, value) { calls.get(id)?.[method](value); },
  close(id) { calls.get(id)?.close(); calls.delete(id); },
};
tell(0, 'loaded');
</script>`;
  return `// Generated from audio.js by scripts/build-webview.js. Do not edit.\nexport default ${JSON.stringify(page)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(src('webview.generated.js'), buildPage());
