import { OneCall } from 'onecall-kit';
import { useOneCall } from 'onecall-kit/react';
import { createOneCall } from 'onecall-kit/server';
import { createServer } from 'node:http';

const client = await OneCall.connect({ serverUrl: 'http://x', authToken: async () => 't' });
client.on('incomingCall', (call) => call.on('ended', ({ reason }) => reason.length));
// @ts-expect-error unknown event
client.on('nope', () => {});
createOneCall({ server: createServer(), authenticate: async (t) => t, saveMessage: (m) => m.text });
export const hook = () => useOneCall({ serverUrl: 'http://x', authToken: 't' }).call?.peer;
