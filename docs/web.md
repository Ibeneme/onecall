# Web guide

## React

### 1. Install

In your React project's folder:

```bash
npx github:Ibeneme/onecall init
```

### 2. Show the example screen

```jsx
import OneCallScreen from './OneCallScreen.jsx';

export default function App() {
  return <OneCallScreen serverUrl="http://localhost:3001" authToken="ada" />;
}
```

- `serverUrl` is the address of your onecall server. In production it starts with `https://`.
- `authToken` proves who the user is. While testing, it is simply the user's name. See the [server guide](server.md) for real sign-in.

### 3. Check the styling

The screen is styled with [Tailwind CSS](https://tailwindcss.com) 4. Projects made with `new web` have it already. If yours does not, the screen works but looks plain. With Vite, add Tailwind like this:

```bash
npm install -D tailwindcss @tailwindcss/vite
```

```js
// vite.config.js
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

export default { plugins: [react(), tailwindcss()] };
```

Then put `@import "tailwindcss";` at the top of a CSS file your app imports. For Next.js and others, see [Tailwind's guide](https://tailwindcss.com/docs/installation).

### 4. Make it yours

Edit `OneCallScreen.jsx` freely, or write your own screen with the hook:

```jsx
import { useOneCall } from 'onecall-kit/react';

const onecall = useOneCall({ serverUrl, authToken });
```

| It gives you | What it is |
|---|---|
| `status` | `connecting`, `online`, `reconnecting` or `offline` |
| `userId` | Who the server says you are |
| `call` | The current call, or `null`. Has `peer`, `incoming`, `state` and `muted` |
| `messages` | A list of `{ id, from, to, text, at }`, oldest first |
| `reads` | When each user last read your messages, such as `{ ben: 1798425600000 }` |
| `error` | The last thing that went wrong, or `null`. Has `code` and `message` |

| Call this | To |
|---|---|
| `startCall(userId)` | Call someone |
| `accept()` | Answer |
| `end()` | Hang up, reject or cancel |
| `toggleMute()` | Turn your microphone off or on |
| `sendMessage(userId, text)` | Send a message |
| `loadMessages(userId, { before })` | Load saved messages. `before` is optional |
| `markRead(userId)` | Tell someone you have read their messages |

Each one resolves to `true` if it worked. If not, it resolves to `false` and sets `error`.

Use the hook **once**, near the top of your app, and pass what you need down. Each use opens its own connection.

### Tokens that expire

Pass a function that fetches a fresh token. It runs on every connect and reconnect. Wrap it in `useCallback`, because a new function means a new connection:

```jsx
const getToken = useCallback(() => fetch('/api/call-token').then((res) => res.text()), []);
useOneCall({ serverUrl, authToken: getToken });
```

## Without React

```js
import { OneCall } from 'onecall-kit';

const client = await OneCall.connect({ serverUrl: 'http://localhost:3001', authToken: 'ada' });

client.on('incomingCall', (call) => {
  call.on('state', (state) => console.log(state));
  call.on('ended', ({ reason, error }) => console.log(reason, error));
  answerButton.onclick = () => call.accept();
  rejectButton.onclick = () => call.reject();
});

const call = await client.call('ben'); // resolves when Ben's phone starts ringing
call.mute();
call.unmute();
await call.end();

client.on('message', (message) => console.log(message.from, message.text));
await client.sendMessage('ben', 'Hello');
const history = await client.getMessages('ben');
const older = await client.getMessages('ben', { before: history[0]?.at });

await client.disconnect(); // ends any call and closes the connection
```

`client.on(...)` returns a function that removes the listener.

### The states of a call

```text
ringing -> connecting -> connected <-> reconnecting
   any of these can go to -> ended
```

### Why a call ended

| `reason` | Meaning |
|---|---|
| `hangup` | Someone hung up |
| `rejected` | The other person said no |
| `cancelled` | The caller gave up before an answer |
| `no_answer` | It rang for 30 seconds |
| `answered_elsewhere` | You answered on another device |
| `connection_lost` | Someone lost their internet for too long |
| `server_closed` | The server stopped |
| `error` | Something failed. Look at `error` |

## Good to know

- Browsers only allow the microphone on `https://` pages, or on `localhost`.
- After being offline, call `loadMessages` to fetch what you missed. New messages are only pushed to connected users.
- To retry a message safely, pass the same id each time: `sendMessage('ben', 'Hi', { clientId: 'abc123' })`. It is saved once. Ids can use letters, numbers, `-` and `_`.
- TypeScript types are included.
