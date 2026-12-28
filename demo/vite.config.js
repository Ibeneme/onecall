import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { createOneCall } from '../src/server.js';

export default defineConfig({
  resolve: { alias: { 'onecall-kit/react': fileURLToPath(new URL('../src/react.js', import.meta.url)) } },
  server: { host: 'localhost' },
  plugins: [react(), tailwindcss(), {
    name: 'onecall-demo-server',
    configureServer({ httpServer }) {
      const messages = [];
      createOneCall({
        server: httpServer,
        authenticate: async (token) => token, // demo only: anyone can be anyone
        saveMessage: (message) => { messages.push(message); },
        loadMessages: ({ user, with: peer, before }) => messages.filter((m) => m.at < before
          && [m.from, m.to].includes(user) && [m.from, m.to].includes(peer)),
        callsPerMinute: Number(process.env.CALLS_PER_MINUTE ?? 10),
      });
    },
  }],
});
