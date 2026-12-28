import type { Server as HttpServer } from 'node:http';
import type { Server as HttpsServer } from 'node:https';
import type { Server as SocketServer } from 'socket.io';
import type { EndReason, Message } from './client.js';

export interface IceServer { urls: string | string[]; username?: string; credential?: string }
export interface CallRecord {
  id: string; from: string; to: string; video: boolean; startedAt: number; answeredAt: number | null; endedAt: number; reason: EndReason;
}
export interface OneCallServerOptions {
  server: HttpServer | HttpsServer;
  /** Return the user's id, or nothing to refuse. */
  authenticate(token: string): Promise<string | null | undefined | false>;
  /** `id` is unique. If it is already saved, do nothing. */
  saveMessage(message: Message): unknown;
  /** Messages between two users sent before `before`, oldest first. */
  loadMessages?(query: { user: string; with: string; before: number }): Message[] | Promise<Message[]>;
  /** Unread messages for a user, counted by sender, such as { ben: 2 }. */
  loadUnread?(user: string): Record<string, number> | Promise<Record<string, number>>;
  saveRead?(read: { reader: string; from: string; at: number }): unknown;
  saveCall?(call: CallRecord): unknown;
  /** Return false to stop `from` calling or messaging `to`. Everyone is allowed by default. */
  canContact?(from: string, to: string): boolean | Promise<boolean>;
  iceServers?: IceServer[] | ((userId: string) => IceServer[] | Promise<IceServer[]>);
  path?: string;
  origins?: string | string[];
  callsPerMinute?: number;
  messagesPerMinute?: number;
  ringSeconds?: number;
  graceSeconds?: number;
}
export function createOneCall(options: OneCallServerOptions): {
  io: SocketServer;
  stats(): { connections: number; calls: number; busy: number };
  /** Ends all calls and closes the HTTP server. */
  close(): Promise<void>;
};
/** iceServers for a coturn server that uses `use-auth-secret`. */
export function coturn(options: { urls: string | string[]; secret: string; hours?: number }): (userId: string) => IceServer[];
