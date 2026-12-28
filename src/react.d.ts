import type { Call, ConnectOptions, Message, OneCallError, Status } from './client.js';

/** If authToken is a function, keep it stable (useCallback): a new one reconnects. */
export function useOneCall(options: ConnectOptions): {
  status: Status | 'connecting';
  userId: string | null;
  call: Call | null;
  messages: Message[];
  /** When each user last read your messages, by user id. */
  reads: Record<string, number>;
  error: OneCallError | null;
  /** Actions resolve to false on failure and set `error`. */
  startCall(userId: string): Promise<boolean>;
  accept(): Promise<boolean>;
  end(): Promise<boolean>;
  toggleMute(): Promise<boolean>;
  sendMessage(userId: string, text: string): Promise<boolean>;
  loadMessages(userId: string, options?: { before?: number }): Promise<boolean>;
  markRead(userId: string): Promise<boolean>;
};
