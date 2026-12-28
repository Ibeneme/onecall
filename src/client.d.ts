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

export interface Call extends Events<{ state: CallState; ended: { reason: EndReason; error?: OneCallError } }> {
  readonly id: string;
  readonly peer: string;
  readonly incoming: boolean;
  readonly state: CallState;
  readonly muted: boolean;
  accept(): Promise<void>;
  reject(): Promise<void>;
  end(): Promise<void>;
  mute(): void;
  unmute(): void;
}

export interface ConnectOptions {
  /** Such as https://api.example.com */
  serverUrl: string;
  /** A token, or a function returning a fresh one for each (re)connect. */
  authToken: string | (() => string | Promise<string>);
  /** Must match the server. Default: /onecall */
  path?: string;
}

export interface OneCall extends Events<{ incomingCall: Call; message: Message; read: { by: string; at: number }; status: Status }> {
  readonly userId: string | null;
  /** Resolves when the other user starts ringing. */
  call(userId: string): Promise<Call>;
  /** Resolves once the server has saved the message. To retry safely, pass the same clientId again. */
  sendMessage(userId: string, text: string, options?: { clientId?: string }): Promise<Message>;
  /** Saved messages with a user, oldest first. Pass the first one's `at` as `before` for the page before it. */
  getMessages(userId: string, options?: { before?: number }): Promise<Message[]>;
  /** Tells the other user you have read their messages. */
  markRead(userId: string): Promise<void>;
  disconnect(): Promise<void>;
}
export const OneCall: { connect(options: ConnectOptions): Promise<OneCall> };
