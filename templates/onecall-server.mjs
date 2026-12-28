// Run: node --env-file=onecall.env onecall-server.mjs
import { createServer } from 'node:http';
import { createOneCall } from 'onecall-kit/server';

const server = createServer((req, res) => res.writeHead(404).end());

// TODO: replace these lists with your database. They are empty again after every restart.
const messages = new Map();
const calls = [];

createOneCall({
  server,

  // TODO: check your real session or JWT here and return the user's id.
  authenticate: async (token) => {
    if (process.env.ONECALL_DEV_AUTH === '1') return token; // anyone can be anyone: testing only
    throw new Error('authenticate is not set up');
  },

  saveMessage: async (message) => { messages.set(message.id, message); },
  loadMessages: async ({ user, with: peer, before }) => [...messages.values()]
    .filter((m) => m.at < before && ((m.from === user && m.to === peer) || (m.from === peer && m.to === user)))
    .slice(-50),
  saveCall: async (call) => { calls.push(call); },
});

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';
server.listen(port, host, () => console.log(`onecall is running on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
