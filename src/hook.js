import { useEffect, useReducer, useRef, useState } from 'react';

const merge = (list, added) => [...new Map([...list, ...added].map((m) => [m.id, m])).values()].sort((a, b) => a.at - b.at);

// Shared by React and React Native: each passes in its own client.
/** If authToken is a function, keep it stable (useCallback): a new one reconnects. */
export function useClient(OneCall, { serverUrl, authToken, path, ringtone }) {
  const client = useRef(null);
  const [status, setStatus] = useState('connecting');
  const [userId, setUserId] = useState(null);
  const [call, setCall] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reads, setReads] = useState({});
  const [unread, setUnread] = useState({});
  const [typing, setTyping] = useState({});
  const [online, setOnline] = useState({});
  const [error, setError] = useState(null);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const add = (added) => setMessages((list) => merge(list, added));

  const track = (next) => {
    setError(null);
    setCall(next);
    next.on('state', refresh);
    next.on('change', refresh);
    next.on('cameraError', setError);
    next.on('ended', ({ error: cause }) => {
      setCall((current) => (current === next ? null : current));
      if (cause) setError(cause);
    });
  };

  useEffect(() => {
    let cancelled = false;
    let connected;
    const typingTimers = new Map();
    const stopTyping = (user) => {
      clearTimeout(typingTimers.get(user));
      typingTimers.delete(user);
      setTyping(({ [user]: _, ...rest }) => rest);
    };
    setStatus('connecting');
    setMessages([]);
    setReads({});
    setUnread({});
    setTyping({});
    setOnline({});
    setError(null);
    OneCall.connect({ serverUrl, authToken, path, ringtone }).then((next) => {
      if (cancelled) return next.disconnect();
      connected = client.current = next;
      const loadUnread = () => next.getUnread().then(setUnread).catch(() => {});
      next.on('status', (value) => {
        setStatus(value);
        if (value === 'online') loadUnread();
        else setOnline({}); // unknown until we are back
      });
      next.on('incomingCall', track);
      next.on('message', (message) => {
        add([message]);
        if (message.from === next.userId) return; // sent from another device
        stopTyping(message.from);
        setUnread((all) => ({ ...all, [message.from]: (all[message.from] ?? 0) + 1 }));
      });
      next.on('read', ({ by, peer, at }) => {
        if (by === next.userId) setUnread(({ [peer]: _, ...rest }) => rest);
        else setReads((all) => ({ ...all, [by]: at }));
      });
      next.on('typing', ({ from }) => {
        clearTimeout(typingTimers.get(from));
        typingTimers.set(from, setTimeout(stopTyping, 4000, from));
        setTyping((all) => ({ ...all, [from]: true }));
      });
      next.on('presence', ({ user, online: isOnline }) => setOnline((all) => ({ ...all, [user]: isOnline })));
      setUserId(next.userId);
      setStatus('online');
      loadUnread();
    }).catch((cause) => {
      if (cancelled) return;
      setStatus('offline');
      setError(cause);
    });
    return () => {
      cancelled = true;
      for (const timer of typingTimers.values()) clearTimeout(timer);
      client.current = null;
      connected?.disconnect();
    };
  }, [OneCall, serverUrl, authToken, path, ringtone]);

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
    status, userId, call, messages, reads, unread, typing, online, error,
    startCall: (to, options) => run(async (c) => track(await c.call(to, options))),
    accept: () => run(() => call?.accept()),
    end: () => run(() => call?.end()),
    toggleMute: () => run(() => { if (call?.muted) call.unmute(); else call?.mute(); refresh(); }),
    toggleCamera: () => run(() => call?.setCamera(!call.camera)),
    sendMessage: (to, text) => run(async (c) => add([await c.sendMessage(to, text)])),
    loadMessages: (peer, options) => run(async (c) => add(await c.getMessages(peer, options))),
    markRead: (peer) => run((c) => c.markRead(peer)),
    sendTyping: (to) => client.current?.sendTyping(to),
    watchUsers: (users) => run((c) => c.watchUsers(users)),
  };
}
