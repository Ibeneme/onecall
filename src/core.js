// Signalling and call state. It knows nothing about sound or video, which each platform passes to createClient.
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

/**
 * Events: 'state' (ringing, connecting, connected, reconnecting, ended), 'ended' ({ reason, error }),
 * 'change' (a camera or stream changed) and 'cameraError' (error).
 */
class Call extends Emitter {
  state = 'ringing';
  muted = false;
  camera = false;
  peerCamera = false;
  localStream = null;
  remoteStream = null;
  #client; #media; #stopRing;

  constructor(client, id, peer, incoming, video) {
    super();
    this.#client = client;
    Object.assign(this, { id, peer, incoming, video });
    this.#stopRing = client._ring(incoming);
  }

  #set(state) {
    if (this.state === state || this.state === 'ended') return;
    this.#stopRing?.();
    this.#stopRing = null;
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
    this.#media?.setMuted(muted);
  }

  /** Turns your camera on or off. Works in voice calls too. */
  async setCamera(on) { await this.#media?.setCamera(on); }

  #change(values) {
    Object.assign(this, values);
    this._emit('change');
  }

  _accepted({ iceServers }) {
    if (this.state === 'ended') return;
    if (this.#media) return this.#media.restart(); // back after a drop: signals may have been missed
    this.#set('connecting');
    this.#media = this.#client._media.open({
      iceServers,
      caller: !this.incoming,
      muted: this.muted,
      video: this.video,
      send: (data) => this.#client._signal(this.id, data),
      onConnected: () => this.#set('connected'),
      onReconnecting: () => { if (this.state === 'connected') this.#set('reconnecting'); },
      onCamera: ({ on, error }) => {
        this.#change({ camera: on });
        if (error) this._emit('cameraError', error);
      },
      onPeerCamera: (on) => { if (on !== this.peerCamera) this.#change({ peerCamera: on }); },
      onLocalStream: (stream) => this.#change({ localStream: stream }),
      onRemoteStream: (stream) => this.#change({ remoteStream: stream }),
      onClosed: (error) => {
        this.#client._request('end', { callId: this.id }).catch(() => {});
        this._finish('error', error);
      },
    });
  }

  _signal(data) { this.#media?.signal(data); }

  _finish(reason, error) {
    if (this.state === 'ended') return;
    this.#client._calls.delete(this.id);
    this.#media?.close();
    this.#set('ended');
    this._emit('ended', { reason, error });
    this._clear();
  }
}

/**
 * Events: 'incomingCall' (call), 'message' (message), 'read' ({ by, peer, at }), 'typing' ({ from }),
 * 'presence' ({ user, online }) and 'status' (online, reconnecting, offline).
 */
class OneCall extends Emitter {
  userId = null;
  _calls = new Map();
  #socket; #ringtone; #watched = []; #lastTyping = new Map();

  constructor({ serverUrl, authToken, path = '/onecall', ringtone = true }, media) {
    super();
    this._media = media;
    this.#ringtone = ringtone;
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
    socket.on('ready', ({ userId }) => { this.userId = userId;
      this._emit('status', 'online');
      if (this.#watched.length) this.watchUsers(this.#watched).catch(() => {}); // the server forgot us
    });
    socket.on('incoming', ({ callId, from, video }) => {
      if (this._calls.has(callId)) return;
      const call = new Call(this, callId, from, true, video);
      this._calls.set(callId, call);
      this._emit('incomingCall', call);
    });
    socket.on('accepted', (msg) => this._calls.get(msg.callId)?._accepted(msg));
    socket.on('signal', ({ callId, data }) => this._calls.get(callId)?._signal(data));
    socket.on('ended', ({ callId, reason }) => this._calls.get(callId)?._finish(reason));
    socket.on('message', (message) => this._emit('message', message));
    for (const event of ['read', 'typing', 'presence']) socket.on(event, (data) => this._emit(event, data));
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

  _ring(incoming) {
    if (!this.#ringtone) return null;
    try { return this._media.ring(incoming); } catch { return null; } // a call without a sound is still a call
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
  async call(userId, { video = false } = {}) {
    const { callId } = await this._request('call', { to: userId, video });
    const call = new Call(this, callId, userId, false, video);
    this._calls.set(callId, call);
    return call;
  }

  /** Resolves once the server has saved the message. To retry safely, pass the same clientId again. */
  async sendMessage(userId, text, { clientId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` } = {}) {
    this.#lastTyping.delete(userId);
    return (await this._request('message', { to: userId, text, clientId })).message;
  }

  /** Saved messages with a user, oldest first. Pass the first one's `at` as `before` for the page before it. */
  async getMessages(userId, { before } = {}) {
    return (await this._request('history', { with: userId, before })).messages;
  }

  /** Tells the other user you have read their messages. */
  async markRead(userId) { await this._request('read', { from: userId }); }

  /** How many unread messages you have from each user, such as { ben: 2 }. */
  async getUnread() { return (await this._request('unread', {})).unread; }

  /** Call this on every key press. It only sends one signal every two seconds. */
  sendTyping(userId) {
    if (!this.#socket.connected || Date.now() - (this.#lastTyping.get(userId) ?? 0) < 2000) return;
    this.#lastTyping.set(userId, Date.now());
    this.#socket.emit('typing', { to: userId });
  }

  /**
   * Says who is online now, such as { ben: true }, and sends 'presence' events when that changes.
   * Each call replaces the list of users being watched.
   */
  async watchUsers(userIds) {
    this.#watched = userIds;
    const { online } = await this._request('watch', { users: userIds });
    for (const [user, isOnline] of Object.entries(online)) this._emit('presence', { user, online: isOnline });
    return online;
  }

  async disconnect() {
    await Promise.all([...this._calls.values()].map((call) => call.end()));
    this._clear();
    this.#socket.off();
    this.#socket.disconnect();
  }
}

/** authToken is a string, or a function returning a fresh token for each (re)connect. */
export const createClient = (media) => ({ connect: (options) => new OneCall(options, media)._start() });
