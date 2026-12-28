import { createElement, useMemo, useState } from 'react';
import { WebView } from 'react-native-webview';
import { createClient } from './core.js';
import { useClient } from './hook.js';
import html from './webview.generated.js';

// Expo Go has no native WebRTC module, but its WebView supports WebRTC. So audio runs in a hidden WebView.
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
    open({ send, onConnected, onReconnecting, onClosed, ...options }) {
      const id = nextId++;
      calls.set(id, { send, onConnected, onReconnecting, onClosed });
      run('open', id, options);
      return {
        setMuted: (muted) => run('call', id, 'setMuted', muted),
        signal: (data) => run('call', id, 'signal', data),
        restart: () => run('call', id, 'restart'),
        close: () => { calls.delete(id); run('close', id); },
      };
    },
    onMessage({ nativeEvent }) {
      const { id, event, data } = JSON.parse(nativeEvent.data);
      if (event === 'loaded') {
        const waiting = queue ?? [];
        queue = null;
        waiting.forEach(inject);
      } else {
        // Errors cross the bridge as plain objects.
        calls.get(id)?.[event](event === 'onClosed' ? Object.assign(new Error(data.message), data) : data);
        if (event === 'onClosed') calls.delete(id);
      }
    },
    // The system can kill a WebView to free memory, which ends the audio.
    crashed() {
      queue = [];
      for (const [id, call] of calls) {
        calls.delete(id);
        call.onClosed(new Error('The audio process stopped.'));
      }
    },
  };
  return bridge;
}

/** Like the React hook, plus `audio`: render it once, and keep it mounted, or calls are silent. */
export function useOneCall(options) {
  const [{ bridge, OneCall }] = useState(() => {
    const created = createBridge();
    return { bridge: created, OneCall: createClient(created) };
  });
  const [restarts, setRestarts] = useState(0);
  const audio = useMemo(() => {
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
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
      containerStyle: { position: 'absolute', width: 1, height: 1, opacity: 0 },
    });
  }, [bridge, restarts]);
  return { ...useClient(OneCall, options), audio };
}
