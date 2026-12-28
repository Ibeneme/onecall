// Signalling and call state. It knows nothing about audio, which each platform passes to createClient.
import { io } from 'socket.io-client';

class Emitter {
  #listeners = new Map();
  on(event, fn) {
    if (!this.#listeners.has(event)) this.#listeners.set(event, new Set());
    this.#listeners.get(event).add(fn);
    return () => this.off(event, fn);
  }
  off(event, fn) { this.#listeners.get(event)?.delete(fn); }
  _emit(event, data) { for (const fn of [...(this.#listeners.get(event) ?? [])]) fn(data); }
  _clear() { this.#listeners.clear(); }
}

const codeError = (code) => Object.assign(new Error(`onecall: ${code}`), { code });

/** Events: 'state' (ringing, connecting, connected, reconnecting, ended) and 'ended' ({ reason, error }). */
class Call extends Emitter {
  state = 'ringing';
  muted = false;
  #client; #audio;

  constructor(client, id, peer, incoming) {
    super();
    this.#client = client;
    Object.assign(this, { id, peer, incoming });
  }

  #set(state) {
    if (this.state === state || this.state === 'ended') return;
    this.state = state;
    this._emit('state', state);
  }

  async accept() {
    if (!this.incoming || this.state !== 'ringing') return;
    this.#set('connecting');
    try {
      await this.#client._request('accept', { callId: this.id });
    } catch (error) {
      if (error.code === 'connection_lost') return; // the reconnect resumes this call
      this._finish('error', error);
      throw error;
    }
  }

  reject() { return this.end(); }

  async end() {
    if (this.state === 'ended') return;
    const told = this.#client._request('end', { callId: this.id }).catch(() => {}); // the server times out by itself
    this._finish('hangup');
    await told;
  }

  mute() { this.#setMuted(true); }
  unmute() { this.#setMuted(false); }
  #setMuted(muted) {
    this.muted = muted;
    this.#audio?.setMuted(muted);
  }

  _accepted({ iceServers }) {
    if (this.state === 'ended') return;
    if (this.#audio) return this.#audio.restart(); // back after a drop: signals may have been missed
    this.#set('connecting');
    this.#audio = this.#client._audio.open({
      iceServers,
      caller: !this.incoming,
      muted: this.muted,
      send: (data) => this.#client._signal(this.id, data),
      onConnected: () => this.#set('connected'),
      onReconnecting: () => { if (this.state === 'connected') this.#set('reconnecting'); },
      onClosed: (error) => {
        this.#client._request('end', { callId: this.id }).catch(() => {});
        this._finish('error', error);
      },
    });
  }

  _signal(data) { this.#audio?.signal(data); }

  _finish(reason, error) {
    if (this.state === 'ended') return;
    this.#client._calls.delete(this.id);
    this.#audio?.close();
    this.#set('ended');
    this._emit('ended', { reason, error });
    this._clear();
  }
}

/** Events: 'incomingCall' (call), 'message' (message), 'read' ({ by, at }), 'status' (online, reconnecting, offline). */
class OneCall extends Emitter {
  userId = null;
  _calls = new Map();
  #socket;

  constructor({ serverUrl, authToken, path = '/onecall' }, audio) {
    super();
    this._audio = audio;
    const socket = this.#socket = io(serverUrl, {
      path,
      forceNew: true,
      autoConnect: false,
      transports: ['websocket', 'polling'], // skip the slower polling start, but fall back to it
      tryAllTransports: true,
      reconnectionDelayMax: 5000,
      // Runs before every connection, so a reconnect gets a fresh token and names the call to resume.
      auth: async (done) => {
        const token = await Promise.resolve(typeof authToken === 'function' ? authToken() : authToken).catch(() => null);
        const [call] = this._calls.values();
        done({ v: 1, token, resume: call?.id });
      },
    });
    socket.on('ready', ({ userId }) => { this.userId = userId; this._emit('status', 'online'); });
    socket.on('incoming', ({ callId, from }) => {
      if (this._calls.has(callId)) return;
      const call = new Call(this, callId, from, true);
      this._calls.set(callId, call);
      this._emit('incomingCall', call);
    });
    socket.on('accepted', (msg) => this._calls.get(msg.callId)?._accepted(msg));
    socket.on('signal', ({ callId, data }) => this._calls.get(callId)?._signal(data));
    socket.on('ended', ({ callId, reason }) => this._calls.get(callId)?._finish(reason));
    socket.on('message', (message) => this._emit('message', message));
    socket.on('read', (read) => this._emit('read', read));
  }

  _start() {
    const socket = this.#socket;
    return new Promise((resolve, reject) => {
      const refused = (error) => {
        socket.disconnect();
        reject(codeError(error.data?.code ?? 'connection_failed'));
      };
      socket.once('connect_error', refused);
      socket.once('ready', () => {
        socket.off('connect_error', refused);
        socket.on('disconnect', () => this.#dropped());
        socket.on('connect_error', (error) => {
          if (socket.active) return; // still retrying
          for (const call of this._calls.values()) call._finish('error', codeError(error.data?.code));
          this._emit('status', 'offline');
        });
        resolve(this);
      });
      socket.connect();
    });
  }

  #dropped() {
    // The server rings again after a reconnect if the call is still waiting.
    for (const call of this._calls.values()) {
      if (call.incoming && call.state === 'ringing') call._finish('connection_lost');
    }
    this._emit('status', 'reconnecting');
    if (!this.#socket.active) this.#socket.connect(); // the server closed it, which is not retried by itself
  }

  _signal(callId, data) {
    // Signals lost while offline do not matter: reconnecting renegotiates.
    if (this.#socket.connected) this.#socket.emit('signal', { callId, data });
  }

  async _request(type, data) {
    if (!this.#socket.connected) throw codeError('connection_lost');
    const reply = await this.#socket.timeout(10_000).emitWithAck(type, data).catch(() => {
      throw codeError(this.#socket.connected ? 'timeout' : 'connection_lost');
    });
    if (reply.error) throw codeError(reply.error);
    return reply;
  }

  /** Resolves when the other user starts ringing. */
  async call(userId) {
    const { callId } = await this._request('call', { to: userId });
    const call = new Call(this, callId, userId, false);
    this._calls.set(callId, call);
    return call;
  }

  /** Resolves once the server has saved the message. To retry safely, pass the same clientId again. */
  async sendMessage(userId, text, { clientId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` } = {}) {
    return (await this._request('message', { to: userId, text, clientId })).message;
  }

  /** Saved messages with a user, oldest first. Pass the first one's `at` as `before` for the page before it. */
  async getMessages(userId, { before } = {}) {
    return (await this._request('history', { with: userId, before })).messages;
  }

  /** Tells the other user you have read their messages. */
  async markRead(userId) { await this._request('read', { from: userId }); }

  async disconnect() {
    await Promise.all([...this._calls.values()].map((call) => call.end()));
    this._clear();
    this.#socket.off();
    this.#socket.disconnect();
  }
}

/** authToken is a string, or a function returning a fresh token for each (re)connect. */
export const createClient = (audio) => ({ connect: (options) => new OneCall(options, audio)._start() });
