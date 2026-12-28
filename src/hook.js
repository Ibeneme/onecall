import { useEffect, useReducer, useRef, useState } from 'react';

const merge = (list, added) => [...new Map([...list, ...added].map((m) => [m.id, m])).values()].sort((a, b) => a.at - b.at);

// Shared by React and React Native: each passes in its own client.
/** If authToken is a function, keep it stable (useCallback): a new one reconnects. */
export function useClient(OneCall, { serverUrl, authToken, path }) {
  const client = useRef(null);
  const [status, setStatus] = useState('connecting');
  const [userId, setUserId] = useState(null);
  const [call, setCall] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reads, setReads] = useState({});
  const [error, setError] = useState(null);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const add = (added) => setMessages((list) => merge(list, added));

  const track = (next) => {
    setError(null);
    setCall(next);
    next.on('state', refresh);
    next.on('ended', ({ error: cause }) => {
      setCall((current) => (current === next ? null : current));
      if (cause) setError(cause);
    });
  };

  useEffect(() => {
    let cancelled = false;
    let connected;
    setStatus('connecting');
    setMessages([]);
    setReads({});
    setError(null);
    OneCall.connect({ serverUrl, authToken, path }).then((next) => {
      if (cancelled) return next.disconnect();
      connected = client.current = next;
      next.on('status', setStatus);
      next.on('incomingCall', track);
      next.on('message', (message) => add([message]));
      next.on('read', ({ by, at }) => setReads((all) => ({ ...all, [by]: at })));
      setUserId(next.userId);
      setStatus('online');
    }).catch((cause) => {
      if (cancelled) return;
      setStatus('offline');
      setError(cause);
    });
    return () => {
      cancelled = true;
      client.current = null;
      connected?.disconnect();
    };
  }, [OneCall, serverUrl, authToken, path]);

  // Failures land in `error`; the result says whether the action worked.
  const run = async (action) => {
    setError(null);
    try {
      if (!client.current) throw new Error('onecall: not connected');
      await action(client.current);
      return true;
    } catch (cause) {
      setError(cause);
      return false;
    }
  };

  return {
    status, userId, call, messages, reads, error,
    startCall: (to) => run(async (c) => track(await c.call(to))),
    accept: () => run(() => call?.accept()),
    end: () => run(() => call?.end()),
    toggleMute: () => run(() => { if (call?.muted) call.unmute(); else call?.mute(); refresh(); }),
    sendMessage: (to, text) => run(async (c) => add([await c.sendMessage(to, text)])),
    loadMessages: (peer, options) => run(async (c) => add(await c.getMessages(peer, options))),
    markRead: (peer) => run((c) => c.markRead(peer)),
  };
}
