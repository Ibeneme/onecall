import { createElement, useMemo, useState } from 'react';
import { WebView } from 'react-native-webview';
import { createClient } from './core.js';
import { useClient } from './hook.js';
import html from './webview.generated.js';

// Expo Go has no native WebRTC module, but its WebView supports WebRTC. So sound and video run in a WebView,
// which stays hidden until there is a picture to show.
// Errors cross the bridge as plain objects.
const toError = (data) => Object.assign(new Error(data.message), data);

function createBridge() {
  const calls = new Map();
  let queue = []; // commands sent before the page has loaded
  let nextId = 1;
  const inject = (code) => bridge.view?.injectJavaScript(`${code};true;`);
  const run = (name, ...args) => {
    const code = `onecall.${name}(${args.map((arg) => JSON.stringify(arg)).join()})`;
    if (queue) queue.push(code);
    else inject(code);
  };

  const bridge = {
    view: null,
    open({ send, onConnected, onReconnecting, onClosed, onCamera, onPeerCamera, onLocalStream, onRemoteStream, ...options }) {
      const id = nextId++;
      calls.set(id, { send, onConnected, onReconnecting, onClosed, onCamera, onPeerCamera }); // the page keeps the streams
      run('open', id, options);
      return {
        setMuted: (muted) => run('call', id, 'setMuted', muted),
        setCamera: async (on) => run('call', id, 'setCamera', on),
        signal: (data) => run('call', id, 'signal', data),
        restart: () => run('call', id, 'restart'),
        close: () => { calls.delete(id); run('close', id); },
      };
    },
    ring(incoming) {
      const id = nextId++;
      run('ring', id, incoming);
      return () => run('stopRing', id);
    },
    onMessage({ nativeEvent }) {
      const { id, event, data } = JSON.parse(nativeEvent.data);
      if (event === 'loaded') {
        const waiting = queue ?? [];
        queue = null;
        waiting.forEach(inject);
      } else {
        calls.get(id)?.[event](event === 'onClosed' ? toError(data) : data?.error ? { ...data, error: toError(data.error) } : data);
        if (event === 'onClosed') calls.delete(id);
      }
    },
    // The system can kill a WebView to free memory, which ends the call.
    crashed() {
      queue = [];
      for (const [id, call] of calls) {
        calls.delete(id);
        call.onClosed(new Error('The call process stopped.'));
      }
    },
  };
  return bridge;
}

const hidden = { position: 'absolute', width: 1, height: 1, opacity: 0 };
const shown = { flex: 1, minHeight: 240, borderRadius: 12, overflow: 'hidden' };

/** Like the React hook, plus `media`: render it once, and keep it mounted. It plays the sound and shows the video. */
export function useOneCall(options) {
  const [{ bridge, OneCall }] = useState(() => {
    const created = createBridge();
    return { bridge: created, OneCall: createClient(created) };
  });
  const [restarts, setRestarts] = useState(0);
  const onecall = useClient(OneCall, options);
  const { call } = onecall;
  const hasPicture = Boolean(call && (call.camera || call.peerCamera));
  const media = useMemo(() => {
    const restart = () => { bridge.crashed(); setRestarts((n) => n + 1); };
    return createElement(WebView, {
      key: restarts,
      ref: (view) => { bridge.view = view; },
      source: { html, baseUrl: 'https://localhost' }, // browsers only allow the microphone on secure pages
      originWhitelist: ['*'],
      onMessage: bridge.onMessage,
      onContentProcessDidTerminate: restart,
      onRenderProcessGone: restart,
      mediaPlaybackRequiresUserAction: false,
      mediaCapturePermissionGrantType: 'grant',
      allowsInlineMediaPlayback: true,
      scrollEnabled: false,
      accessibilityElementsHidden: !hasPicture,
      importantForAccessibility: hasPicture ? 'auto' : 'no-hide-descendants',
      containerStyle: hasPicture ? shown : hidden,
    });
  }, [bridge, restarts, hasPicture]);
  return { ...onecall, media };
}
