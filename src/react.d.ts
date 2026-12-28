import type { Call, ConnectOptions, Message, OneCallError, Status } from './client.js';

/** If authToken is a function, keep it stable (useCallback): a new one reconnects. */
export function useOneCall(options: ConnectOptions): {
  status: Status | 'connecting';
  userId: string | null;
  call: Call | null;
  messages: Message[];
  /** When each user last read your messages, by user id. */
  reads: Record<string, number>;
  /** Unread messages from each user, such as { ben: 2 }. */
  unread: Record<string, number>;
  /** Users who are typing to you now, such as { ben: true }. */
  typing: Record<string, true>;
  /** Watched users, such as { ben: true, cy: false }. */
  online: Record<string, boolean>;
  error: OneCallError | null;
  /** Actions resolve to false on failure and set `error`. */
  startCall(userId: string, options?: { video?: boolean }): Promise<boolean>;
  accept(): Promise<boolean>;
  end(): Promise<boolean>;
  toggleMute(): Promise<boolean>;
  toggleCamera(): Promise<boolean>;
  sendMessage(userId: string, text: string): Promise<boolean>;
  loadMessages(userId: string, options?: { before?: number }): Promise<boolean>;
  markRead(userId: string): Promise<boolean>;
  sendTyping(userId: string): void;
  watchUsers(userIds: string[]): Promise<boolean>;
};
