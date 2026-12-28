import { createHmac, randomUUID } from 'node:crypto';
import { Server } from 'socket.io';

class OneCallError extends Error {}
const fail = (code) => { throw new OneCallError(code); };
const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200;
const room = (user) => `user:${user}`;
const watchers = (user) => `watch:${user}`;

/** iceServers for a coturn server that uses `use-auth-secret`. Each user gets a password that expires. */
export const coturn = ({ urls, secret, hours = 12 }) => (userId) => {
  const username = `${Math.floor(Date.now() / 1000) + hours * 3600}:${userId}`;
  return [{ urls, username, credential: createHmac('sha1', secret).update(username).digest('base64') }];
};

// shortcut: call state lives in this process, move it to Redis before running more than one server
export function createOneCall({
  server,
  authenticate, // async (token) => userId, or a falsy value to refuse
  saveMessage, // async ({ id, from, to, text, at }) => void
  loadMessages, // async ({ user, with, before }) => messages, oldest first
  loadUnread, // async (user) => ({ [from]: count }), unread messages for a user
  saveRead, // async ({ reader, from, at }) => void
  saveCall, // async ({ id, from, to, video, startedAt, answeredAt, endedAt, reason }) => void
  canContact = () => true, // async (from, to) => false to refuse a call or message
  iceServers = [{ urls: 'stun:stun.l.google.com:19302' }], // a list, or async (userId) => list
  path = '/onecall',
  origins = '*', // web pages allowed to connect. Sign-in uses a token, not cookies, so any is safe
  callsPerMinute = 10,
  messagesPerMinute = 60,
  ringSeconds = 30,
  graceSeconds = 15, // how long a call survives a lost connection
}) {
  if (!authenticate || !saveMessage) throw new Error('onecall: authenticate and saveMessage are required');

  const io = new Server(server, {
    path,
    serveClient: false,
    cors: { origin: origins },
    maxHttpBufferSize: 64 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8000,
  });
  const calls = new Map(); // callId -> call
  const busy = new Map(); // userId -> call
  const hits = new Map(); // rate limit counters
  const recent = new Map(); // message id -> { saved, at }, so a retried message is saved once

  const online = (user) => io.of('/').adapter.rooms.has(room(user));
  const announce = (user, isOnline) => io.to(watchers(user)).emit('presence', { user, online: isOnline });
  const other = (call, user) => (call.from === user ? call.to : call.from);
  const isIn = (call, user) => call && (call.from === user || call.to === user);

  function limit(kind, user, max) {
    const key = `${kind}:${user}`;
    let hit = hits.get(key);
    if (!hit || hit.reset < Date.now()) hits.set(key, (hit = { n: 0, reset: Date.now() + 60_000 }));
    if (++hit.n > max) fail('rate_limited');
  }

  function endCall(call, reason) {
    if (!calls.delete(call.id)) return;
    clearTimeout(call.ringTimer);
    for (const timer of call.grace.values()) clearTimeout(timer);
    for (const user of [call.from, call.to]) {
      busy.delete(user);
      io.to(room(user)).emit('ended', { callId: call.id, reason });
    }
    const { id, from, to, video, startedAt, answeredAt } = call;
    Promise.resolve({ id, from, to, video, startedAt, answeredAt, endedAt: Date.now(), reason })
      .then(saveCall).catch((error) => console.error('onecall: saveCall failed:', error));
  }

  async function openCall(call, users) {
    try {
      const lists = await Promise.all(users.map((user) => (typeof iceServers === 'function' ? iceServers(user) : iceServers)));
      if (!calls.has(call.id)) return;
      // Both sides hear about it in the same moment, before either can send a signal.
      users.forEach((user, i) => call.sockets.get(user).emit('accepted', { callId: call.id, iceServers: lists[i] }));
    } catch (error) {
      endCall(call, 'error');
      throw error;
    }
  }

  function accept(call, socket) {
    const { user } = socket.data;
    call.answeredAt = Date.now();
    clearTimeout(call.ringTimer);
    call.sockets.set(user, socket);
    socket.to(room(user)).emit('ended', { callId: call.id, reason: 'answered_elsewhere' });
    return openCall(call, [call.from, call.to]);
  }

  async function resume(socket, callId) {
    const { user } = socket.data;
    const call = calls.get(callId);
    if (!isIn(call, user)) return socket.emit('ended', { callId, reason: 'connection_lost' });
    clearTimeout(call.grace.get(user));
    // A callee only resumes a call it accepted, so a call still ringing here lost its accept message.
    if (!call.answeredAt && call.to === user) return accept(call, socket);
    call.sockets.set(user, socket);
    if (call.answeredAt) await openCall(call, [user]);
  }

  const actions = {
    async call(socket, { to, video }) {
      const { user } = socket.data;
      if (!isId(to) || to === user) fail('invalid_user');
      limit('call', user, callsPerMinute);
      if (!(await canContact(user, to))) fail('not_allowed');
      if (!socket.connected) return;
      if (busy.has(user)) fail('in_call');
      if (!online(to)) fail('offline');
      if (busy.has(to)) fail('busy');
      const call = { id: randomUUID(), from: user, to, video: video === true, startedAt: Date.now(), answeredAt: null, sockets: new Map([[user, socket]]), grace: new Map() };
      call.ringTimer = setTimeout(endCall, ringSeconds * 1000, call, 'no_answer');
      calls.set(call.id, call);
      busy.set(user, call).set(to, call);
      io.to(room(to)).emit('incoming', { callId: call.id, from: user, video: call.video });
      return { callId: call.id };
    },
    async accept(socket, { callId }) {
      const call = calls.get(callId);
      if (!call || call.to !== socket.data.user || call.answeredAt) fail('call_not_found');
      await accept(call, socket);
    },
    end(socket, { callId }) {
      const { user } = socket.data;
      const call = calls.get(callId);
      if (!isIn(call, user)) return;
      endCall(call, call.answeredAt ? 'hangup' : call.from === user ? 'cancelled' : 'rejected');
    },
    signal(socket, { callId, data }) {
      const { user } = socket.data;
      const call = calls.get(callId);
      if (!call?.answeredAt || call.sockets.get(user) !== socket || !data || typeof data !== 'object') return;
      limit('signal', user, 600);
      call.sockets.get(other(call, user)).emit('signal', { callId, data });
    },
    async message(socket, { to, text, clientId }) {
      const { user } = socket.data;
      if (!isId(to) || to === user) fail('invalid_user');
      if (typeof text !== 'string' || !text.trim() || text.length > 4000) fail('invalid_text');
      if (typeof clientId !== 'string' || !/^[\w-]{1,64}$/.test(clientId)) fail('invalid_client_id');
      limit('message', user, messagesPerMinute);
      const id = `${user}:${clientId}`; // the sender is part of the id, so nobody can reuse another user's
      if (recent.has(id)) return { message: await recent.get(id).saved };
      const message = { id, from: user, to, text, at: Date.now() };
      // Save one at a time per connection, so messages arrive in the order they were sent.
      const saved = (socket.data.lastSave ?? Promise.resolve()).then(async () => {
        if (!(await canContact(user, to))) fail('not_allowed');
        await saveMessage(message);
        return message;
      });
      recent.set(id, { saved, at: message.at });
      socket.data.lastSave = saved.catch(() => recent.delete(id));
      await saved;
      io.to(room(to)).emit('message', message);
      socket.to(room(user)).emit('message', message); // the sender's other devices
      return { message };
    },
    async history(socket, { with: peer, before }) {
      if (!loadMessages) fail('not_supported');
      if (!isId(peer)) fail('invalid_user');
      limit('history', socket.data.user, 60);
      return { messages: await loadMessages({ user: socket.data.user, with: peer, before: Number.isFinite(before) ? before : Date.now() + 1 }) };
    },
    async read(socket, { from }) {
      if (!isId(from)) fail('invalid_user');
      const { user } = socket.data;
      limit('read', user, 120);
      if (!(await canContact(user, from))) fail('not_allowed');
      const at = Date.now();
      await saveRead?.({ reader: user, from, at });
      const read = { by: user, peer: from, at };
      io.to(room(from)).emit('read', read);
      io.to(room(user)).emit('read', read); // clears the count on all of the reader's devices
    },
    async unread(socket) {
      const { user } = socket.data;
      limit('unread', user, 60);
      return { unread: (await loadUnread?.(user)) ?? {} };
    },
    async typing(socket, { to }) {
      const { user } = socket.data;
      if (!isId(to)) fail('invalid_user');
      limit('typing', user, 60);
      if (await canContact(user, to)) io.to(room(to)).emit('typing', { from: user });
    },
    async watch(socket, { users }) {
      if (!Array.isArray(users) || users.length > 200 || !users.every(isId)) fail('invalid_user');
      const { user } = socket.data;
      limit('watch', user, 60);
      const turn = socket.data.watchTurn = Symbol('watch');
      const allowed = await Promise.all(users.map((id) => canContact(user, id)));
      if (socket.data.watchTurn !== turn) return { online: {} }; // a newer list replaced this one
      for (const name of socket.rooms) if (name.startsWith('watch:')) socket.leave(name);
      const seen = users.filter((id, i) => allowed[i]);
      for (const id of seen) socket.join(watchers(id));
      return { online: Object.fromEntries(seen.map((id) => [id, online(id)])) };
    },
  };

  io.use(async (socket, next) => {
    const refuse = (code) => next(Object.assign(new Error(code), { data: { code } }));
    const { v, token } = socket.handshake.auth;
    if (v !== 1) return refuse('unsupported_version');
    const user = await Promise.resolve(token).then(authenticate).catch(() => null);
    if (!isId(user)) return refuse('unauthorized');
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    const { resume: callId } = socket.handshake.auth;
    if (!online(user)) announce(user, true);
    socket.join(room(user));
    socket.emit('ready', { userId: user });
    if (callId) resume(socket, callId).catch((error) => console.error('onecall:', error));
    const ringing = busy.get(user);
    if (ringing && !ringing.answeredAt && ringing.to === user) socket.emit('incoming', { callId: ringing.id, from: ringing.from, video: ringing.video });

    for (const [name, action] of Object.entries(actions)) {
      socket.on(name, async (data, reply) => {
        const answer = typeof reply === 'function' ? reply : () => {};
        try {
          answer({ ...(await action(socket, data ?? {})) });
        } catch (error) {
          if (!(error instanceof OneCallError)) console.error('onecall:', error);
          answer({ error: error instanceof OneCallError ? error.message : 'server_error' });
        }
      });
    }
    socket.on('disconnect', () => {
      // Wait a moment, so a quick reconnect does not flicker.
      if (!online(user)) setTimeout(() => { if (!online(user)) announce(user, false); }, 3000).unref();
      const call = busy.get(user);
      if (call?.sockets.get(user) === socket) {
        call.grace.set(user, setTimeout(endCall, graceSeconds * 1000, call, 'connection_lost'));
      }
    });
  });

  const sweep = setInterval(() => {
    for (const [key, hit] of hits) if (hit.reset < Date.now()) hits.delete(key);
    for (const [id, { at }] of recent) if (at < Date.now() - 10 * 60_000) recent.delete(id);
  }, 30_000).unref(); // never the reason a process stays open

  return {
    io,
    stats: () => ({ connections: io.of('/').sockets.size, calls: calls.size, busy: busy.size }),
    async close() {
      clearInterval(sweep);
      for (const call of [...calls.values()]) endCall(call, 'server_closed');
      await io.close(); // also closes the HTTP server
    },
  };
}
