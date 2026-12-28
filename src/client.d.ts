export interface Message { id: string; from: string; to: string; text: string; /** Milliseconds since 1970. */ at: number }
export type CallState = 'ringing' | 'connecting' | 'connected' | 'reconnecting' | 'ended';
export type EndReason =
  | 'hangup' | 'rejected' | 'cancelled' | 'no_answer' | 'answered_elsewhere' | 'connection_lost' | 'server_closed' | 'error';
export type Status = 'online' | 'reconnecting' | 'offline';
/** `code` is set on errors from onecall, such as 'offline', 'busy' or 'not_allowed'. */
export type OneCallError = Error & { code?: string };

interface Events<Map> {
  /** Returns a function that removes the listener. */
  on<K extends keyof Map>(event: K, listener: (data: Map[K]) => void): () => void;
  off<K extends keyof Map>(event: K, listener: (data: Map[K]) => void): void;
}

export interface Call extends Events<{
  state: CallState;
  ended: { reason: EndReason; error?: OneCallError };
  /** A camera or stream changed. */
  change: void;
  cameraError: OneCallError;
}> {
  readonly id: string;
  readonly peer: string;
  readonly incoming: boolean;
  readonly state: CallState;
  readonly muted: boolean;
  /** Started as a video call. */
  readonly video: boolean;
  /** Your camera is on. */
  readonly camera: boolean;
  /** The other person's camera is on. */
  readonly peerCamera: boolean;
  /** Pictures to show in a <video> element. Always null in React Native. */
  readonly localStream: MediaStream | null;
  readonly remoteStream: MediaStream | null;
  accept(): Promise<void>;
  reject(): Promise<void>;
  end(): Promise<void>;
  mute(): void;
  unmute(): void;
  /** Turns your camera on or off. Works in voice calls too. */
  setCamera(on: boolean): Promise<void>;
}

export interface ConnectOptions {
  /** Such as https://api.example.com */
  serverUrl: string;
  /** A token, or a function returning a fresh one for each (re)connect. */
  authToken: string | (() => string | Promise<string>);
  /** Must match the server. Default: /onecall */
  path?: string;
  /** Set to false to play your own ringing sound, or none. */
  ringtone?: boolean;
}

export interface OneCall extends Events<{
  incomingCall: Call;
  message: Message;
  /** `by` has read the messages from `peer`. */
  read: { by: string; peer: string; at: number };
  typing: { from: string };
  presence: { user: string; online: boolean };
  status: Status;
}> {
  readonly userId: string | null;
  /** Resolves when the other user starts ringing. */
  call(userId: string, options?: { video?: boolean }): Promise<Call>;
  /** Resolves once the server has saved the message. To retry safely, pass the same clientId again. */
  sendMessage(userId: string, text: string, options?: { clientId?: string }): Promise<Message>;
  /** Saved messages with a user, oldest first. Pass the first one's `at` as `before` for the page before it. */
  getMessages(userId: string, options?: { before?: number }): Promise<Message[]>;
  /** Tells the other user you have read their messages. */
  markRead(userId: string): Promise<void>;
  /** How many unread messages you have from each user. */
  getUnread(): Promise<Record<string, number>>;
  /** Call this on every key press. */
  sendTyping(userId: string): void;
  /** Says who is online, and sends 'presence' events on changes. Each call replaces the list. Up to 200 users. */
  watchUsers(userIds: string[]): Promise<Record<string, boolean>>;
  disconnect(): Promise<void>;
}
export const OneCall: { connect(options: ConnectOptions): Promise<OneCall> };
