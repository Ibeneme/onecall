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
| `call` | The current call, or `null`. Has `peer`, `incoming`, `state`, `muted`, and the [video fields](#video) |
| `messages` | A list of `{ id, from, to, text, at }`, oldest first |
| `reads` | When each user last read your messages, such as `{ ben: 1798425600000 }` |
| `unread` | How many unread messages you have from each user, such as `{ ben: 2 }` |
| `typing` | Who is typing to you right now, such as `{ ben: true }` |
| `online` | Whether the users you watch are online, such as `{ ben: true, cy: false }` |
| `error` | The last thing that went wrong, or `null`. Has `code` and `message` |

| Call this | To |
|---|---|
| `startCall(userId)` | Call someone. For video: `startCall(userId, { video: true })` |
| `accept()` | Answer |
| `end()` | Hang up, reject or cancel |
| `toggleMute()` | Turn your microphone off or on |
| `toggleCamera()` | Turn your camera on or off, in any call |
| `sendMessage(userId, text)` | Send a message |
| `loadMessages(userId, { before })` | Load saved messages. `before` is optional |
| `markRead(userId)` | Tell someone you have read their messages, and clear their unread count |
| `sendTyping(userId)` | Say you are typing. Call it on every key press; it limits itself |
| `watchUsers([userId, ...])` | Choose whose online status to follow, up to 200 people. Each call replaces the list |

Each one, except `sendTyping`, resolves to `true` if it worked. If not, it resolves to `false` and sets `error`.

Use the hook **once**, near the top of your app, and pass what you need down. Each use opens its own connection.

### Video

Any call can have video. `{ video: true }` only means your camera starts on. Either person can turn theirs on or off later with `toggleCamera()`, even in a call that began as voice.

| `call` field | Meaning |
|---|---|
| `video` | It started as a video call |
| `camera` | Your camera is on |
| `peerCamera` | The other person's camera is on |
| `localStream` | Your picture, or `null` |
| `remoteStream` | Their picture. Show it only while `peerCamera` is true |

A stream goes into a `<video>` element like this:

```jsx
function Video({ stream }) {
  const element = useRef(null);
  useEffect(() => { element.current.srcObject = stream; }, [stream]);
  return <video ref={element} autoPlay muted playsInline />;
}

{call?.peerCamera && <Video stream={call.remoteStream} />}
```

Keep `muted`. The sound plays separately, so without it you would hear everything twice.

If someone has no camera, or does not allow it, the call carries on with sound only.

### Ringing sounds

onecall plays a ringing sound for both people. To use your own, turn it off with `useOneCall({ serverUrl, authToken, ringtone: false })` and play yours while `call.state` is `ringing`.

Browsers do not let a page make any sound until the user has clicked or typed on it. So a tab that was opened and never touched shows the call, but stays silent.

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

// For video: client.call('ben', { video: true })
const call = await client.call('ben'); // resolves when Ben's phone starts ringing
call.mute();
call.unmute();
await call.setCamera(true);
call.on('change', () => showVideo(call.peerCamera && call.remoteStream));
call.on('cameraError', (error) => console.log(error));
await call.end();

client.on('message', (message) => console.log(message.from, message.text));
await client.sendMessage('ben', 'Hello');
const history = await client.getMessages('ben');
const older = await client.getMessages('ben', { before: history[0]?.at });

await client.getUnread(); // { ben: 2 }
await client.markRead('ben');
client.sendTyping('ben');
client.on('typing', ({ from }) => {}); // hide it again after about 4 seconds
await client.watchUsers(['ben']); // { ben: true }
client.on('presence', ({ user, online }) => {});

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

- Browsers only allow the microphone and camera on `https://` pages, or on `localhost`.
- After being offline, call `loadMessages` to fetch what you missed. New messages are only pushed to connected users.
- To retry a message safely, pass the same id each time: `sendMessage('ben', 'Hi', { clientId: 'abc123' })`. It is saved once. Ids can use letters, numbers, `-` and `_`.
- TypeScript types are included.
