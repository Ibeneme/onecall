# onecall-kit

**Voice calls, video calls and chat for React, React Native, Expo and Node.js.**

[![npm version](https://img.shields.io/npm/v/onecall-kit)](https://www.npmjs.com/package/onecall-kit)
[![license](https://img.shields.io/npm/l/onecall-kit)](LICENSE)
[![test](https://github.com/Ibeneme/onecall/actions/workflows/test.yml/badge.svg)](https://github.com/Ibeneme/onecall/actions/workflows/test.yml)

Add one-to-one voice calls, video calls and chat to your app. It works with **React**, **React Native** and **Expo, including Expo Go**, and uses a small **Node.js** server.

It is built on [Socket.IO](https://socket.io) and [WebRTC](https://webrtc.org). There is no media server to install, no API key and no paid service.

```bash
npm install onecall-kit
```

New here? Skip the install and [try it in five minutes](#try-it-in-five-minutes) with ready-made apps. For every step explained, read the [installation guide](docs/installation.md).

## What you get

- Voice and video calls, with ringing sounds, mute, and a camera you can turn on mid-call
- Chat with history, typing indicators, read receipts and unread counts
- Online status for the people you choose
- Calls that survive a short connection drop
- Ready-made screens for web and phone, or a hook to build your own
- TypeScript types included

**Good for:** marketplaces, delivery and ride apps, dating apps, telehealth, tutoring, customer support, and any app where two people need to talk.

## What works where

| | Works with | Import from |
|---|---|---|
| **Web, React** | React 18 or newer | `onecall-kit/react` |
| **Web, no React** | Any modern browser | `onecall-kit` |
| **Phone** | Expo, Expo Go and React Native | `onecall-kit/react-native` |
| **Server** | Node.js 20.6 or newer, with or without Express | `onecall-kit/server` |

Tested in Chrome on every change. Voice calls and chat were also tested in Expo Go on the iOS Simulator. Video on phones, Android and physical phones have not been tested yet.

## On this page

- [Try it in five minutes](#try-it-in-five-minutes)
- [Add it to your own app](#add-it-to-your-own-app)
- [How it works](#how-it-works)
- [The code, piece by piece](#the-code-piece-by-piece)
- [Everything the hook gives you](#everything-the-hook-gives-you)
- [Server options](#server-options)
- [Error codes](#error-codes)
- [Safety](#safety)
- [Common questions](#common-questions)
- [All the guides](#all-the-guides)

## Try it in five minutes

You need [Node.js](https://nodejs.org) 20.6 or newer. Check with `node --version`.

**1. Create a server and start it.**

```bash
npx onecall-kit new server my-server
cd my-server
npm start
```

You should see `onecall is running on http://127.0.0.1:3001`. Leave this window open.

**2. Open a second terminal window. Create a web app and start it.**

```bash
npx onecall-kit new web my-web
cd my-web
npm start
```

**3. Make a call.** Open the address it prints, usually http://localhost:5173, in two browser tabs. Sign in as `ada` in one and `ben` in the other. In Ada's tab, type `ben` and press **Call** or **Video call**. In Ben's tab, press **Accept**. Allow the microphone and camera when the browser asks.

Use headphones: two tabs on one computer can echo.

**On a phone instead?** Follow the [React Native and Expo guide](docs/react-native.md).

> The package is called [`onecall-kit`](https://www.npmjs.com/package/onecall-kit). The npm package named `onecall` is a different project.

## Add it to your own app

Open a terminal in your project's folder and run:

```bash
npx onecall-kit init
```

It works out what kind of project you have, lists every change, and asks before making any. It never overwrites a file. Run it once in your app and once in your server project.

| Your project | What it adds |
|---|---|
| React | `OneCallScreen.jsx`, a working screen styled with Tailwind CSS |
| Expo | `OneCallScreen.jsx`, `react-native-webview`, NativeWind for styling, and microphone and camera permissions in `app.json` |
| React Native | The same, with the permissions in the Android and iOS project files |
| Node.js | `onecall-server.mjs` and `onecall.env.example` |

If something is not working, run `npx onecall-kit doctor`.

## How it works

```text
   Ada's app                 Your server                 Ben's app
       |--- "call Ben" ---------->|                          |
       |                          |--- "Ada is calling" ---->|
       |                          |<-- "accept" -------------|
       |<====== the two apps swap connection details =======>|
       |                                                     |
       |<===== sound and video, directly between them ======>|
```

1. Each app signs in to your server and keeps a Socket.IO connection open. Calls and messages are announced over it.
2. When Ben accepts, the server passes connection details between the two apps. This is called **signalling**.
3. WebRTC then sends the sound and picture **straight from one app to the other**. It does not go through your server, so calls start quickly and your server stays small.

Some office and mobile networks block direct connections. For those you add a relay, called a **TURN server**. You do not need one to try onecall, but you do need one before real people use it. See [Going live](docs/production.md).

## The code, piece by piece

### Server (Node.js)

```js
import { createServer } from 'node:http';
import { createOneCall } from 'onecall-kit/server';

const server = createServer();

createOneCall({
  server,
  authenticate: async (token) => checkMyToken(token), // return the user's id
  saveMessage: async (message) => saveToMyDatabase(message),
});

server.listen(3001);
```

`checkMyToken` and `saveToMyDatabase` are yours to write. The [server guide](docs/server.md) shows both, using JWT and PostgreSQL. Using Express? Pass `createServer(app)`.

### Voice and video calls (React)

```jsx
import { useEffect, useRef } from 'react';
import { useOneCall } from 'onecall-kit/react';

function Video({ stream }) {
  const element = useRef(null);
  useEffect(() => { element.current.srcObject = stream; }, [stream]);
  return <video ref={element} autoPlay muted playsInline />; // the sound plays separately
}

export function Calls({ token }) {
  const { call, startCall, accept, end, toggleMute, toggleCamera } = useOneCall({
    serverUrl: 'http://localhost:3001',
    authToken: token,
  });

  if (!call) {
    return (
      <>
        <button onClick={() => startCall('ben')}>Call Ben</button>
        <button onClick={() => startCall('ben', { video: true })}>Video call Ben</button>
      </>
    );
  }
  return (
    <>
      <p>{call.peer}: {call.state}</p>
      {call.peerCamera && <Video stream={call.remoteStream} />}
      {call.incoming && call.state === 'ringing' && <button onClick={accept}>Answer</button>}
      <button onClick={toggleMute}>{call.muted ? 'Unmute' : 'Mute'}</button>
      <button onClick={toggleCamera}>{call.camera ? 'Camera off' : 'Camera on'}</button>
      <button onClick={end}>Hang up</button>
    </>
  );
}
```

### Chat (React)

```jsx
const { messages, typing, unread, sendMessage, sendTyping, loadMessages, markRead } = useOneCall({ serverUrl, authToken });

await loadMessages('ben');          // earlier messages
await sendMessage('ben', 'Hello');
sendTyping('ben');                  // call it on every key press
await markRead('ben');              // clears unread.ben
```

Use the hook **once** in your app and share what it returns. Each use opens its own connection.

### Phone (Expo and React Native)

```bash
npx expo install react-native-webview
```

```jsx
import { Button, View } from 'react-native';
import { useOneCall } from 'onecall-kit/react-native';

export function Calls({ token }) {
  const { media, call, startCall, accept, end } = useOneCall({
    serverUrl: 'http://192.168.1.20:3001', // your computer's Wi-Fi address, not localhost
    authToken: token,
  });
  return (
    <View style={{ flex: 1 }}>
      {media}
      {!call && <Button title="Call Ben" onPress={() => startCall('ben')} />}
      {call?.incoming && call.state === 'ringing' && <Button title="Answer" onPress={accept} />}
      {call && <Button title="Hang up" onPress={end} />}
    </View>
  );
}
```

**Always render `{media}`.** It plays the sound and shows the video. Your app also needs microphone and camera permissions, which `npx onecall-kit init` adds for you.

### Without React

```js
import { OneCall } from 'onecall-kit';

const client = await OneCall.connect({ serverUrl: 'http://localhost:3001', authToken: 'ada' });
client.on('incomingCall', (call) => { if (confirm(`Answer ${call.peer}?`)) call.accept(); else call.end(); });
client.on('message', (message) => console.log(message.from, message.text));

const call = await client.call('ben');
await client.sendMessage('ben', 'Hello');
```

## Everything the hook gives you

| Value | What it is |
|---|---|
| `status` | `connecting`, `online`, `reconnecting` or `offline` |
| `userId` | Who the server says you are |
| `call` | The current call, or `null`. Has `peer`, `incoming`, `state`, `muted`, `video`, `camera`, `peerCamera`, `localStream` and `remoteStream` |
| `messages` | A list of `{ id, from, to, text, at }`, oldest first |
| `reads` | When each user last read your messages |
| `unread` | Unread messages from each user, such as `{ ben: 2 }` |
| `typing` | Who is typing to you, such as `{ ben: true }` |
| `online` | Whether the users you watch are online, such as `{ ben: true }` |
| `error` | The last problem, or `null`. Has `code` and `message` |
| `media` | React Native only. Render it once |

| Function | What it does |
|---|---|
| `startCall(userId, { video })` | Call someone. `video` is optional |
| `accept()` | Answer |
| `end()` | Hang up, reject or cancel |
| `toggleMute()` | Turn your microphone off or on |
| `toggleCamera()` | Turn your camera on or off, even in a voice call |
| `sendMessage(userId, text)` | Send a message |
| `loadMessages(userId, { before })` | Load saved messages |
| `markRead(userId)` | Mark someone's messages as read |
| `sendTyping(userId)` | Say you are typing |
| `watchUsers([userId])` | Choose whose online status to follow |

`call.state` moves through `ringing`, `connecting`, `connected`, sometimes `reconnecting`, then the call becomes `null`.

## Server options

| Option | What it is for |
|---|---|
| `server` | **Required.** Your Node.js HTTP or HTTPS server |
| `authenticate(token)` | **Required.** Return the user's id, or nothing to refuse |
| `saveMessage(message)` | **Required.** Save a message in your database |
| `loadMessages({ user, with, before })` | Return earlier messages |
| `loadUnread(user)`, `saveRead({ reader, from, at })` | Keep unread counts |
| `saveCall(call)` | Save each finished call, for a call history |
| `canContact(from, to)` | Return `false` to stop someone calling or messaging another person |
| `iceServers` | Your STUN and TURN servers. `coturn()` makes safe, short-lived passwords for you |
| `origins` | Which websites may connect. All, unless you list some |
| `callsPerMinute`, `messagesPerMinute` | Limits for each user. 10 and 60 unless you change them |
| `ringSeconds`, `graceSeconds` | How long to ring, and how long to wait for a dropped connection. 30 and 15 unless you change them |
| `path` | The address used on your server. `/onecall` unless you change it |

Defaults and full examples are in the [server guide](docs/server.md).

## Error codes

| `error.code` | What it means |
|---|---|
| `connection_failed` | The app cannot reach the server. On a phone, do not use `localhost` |
| `unauthorized` | `authenticate` refused the token |
| `offline` | The other person does not have the app open |
| `busy`, `in_call` | They are, or you are, already on a call |
| `not_allowed` | `canContact` said no |
| `rate_limited` | Too many calls or messages in a minute |
| `media_connection_failed` | A strict network blocked the call. [Add a TURN server](docs/production.md) |
| `insecure_page` | The page needs `https://` or `localhost` |

The rest, with fixes, are in [Problems and fixes](docs/troubleshooting.md).

## Safety

- Sound and video are encrypted between the two apps. This is part of WebRTC.
- Your server decides who everyone is. An app cannot pretend to be another user, as long as your `authenticate` checks tokens properly.
- Calls and messages are rate limited from the start.
- Keep secrets, such as your TURN secret, on the server. Never put them in an app.
- Use `https://` in production. Read [Going live](docs/production.md) first.
- Chat messages are **not** end-to-end encrypted: your server can read them, because it saves them.

## Common questions

**Is it free?** Yes, under the MIT license. You pay only for your own server, and a TURN server if you use one.

**Does it work in Expo Go?** Yes. You do not need a development build.

**Does the phone ring when the app is closed?** No, not yet. Both people need the app open.

**Can I make group calls?** No. Calls are between two people.

**Can I run several copies of the server?** Not yet. Run one copy.

**Does my server carry the calls?** No. Sound and video go directly between the two people, or through your TURN server when a network blocks that.

**Do I have to use Tailwind?** No. Only the example screens use it. The hook has no styling.

## All the guides

| Guide | Read it when |
|---|---|
| [Installation](docs/installation.md) | You want every step explained, or an installation failed |
| [Web](docs/web.md) | You are building a React or plain JavaScript app |
| [React Native and Expo](docs/react-native.md) | You are building a phone app |
| [Server](docs/server.md) | You want real sign-in, a database, or to limit who can call whom |
| [Going live](docs/production.md) | Real people are about to use it |
| [Problems and fixes](docs/troubleshooting.md) | Something is not working |
| [Protocol](PROTOCOL.md) | You are writing a client or server in another language |

Every folder in this project has its own README that explains the files in it:

| Folder | What is inside |
|---|---|
| [`src/`](src/README.md) | The library: server, client, hooks, sound and video |
| [`bin/`](bin/README.md) | The `init`, `new` and `doctor` commands |
| [`templates/`](templates/README.md) | The files those commands copy into your project |
| [`demo/`](demo/README.md) | A demo that runs from this folder |
| [`test/`](test/README.md) | The automated tests |
| [`scripts/`](scripts/README.md) | A build step for the phone version |
| [`docs/`](docs/README.md) | The guides |

## Not built yet

Ringing while the app is closed, screen sharing, group calls, Flutter and a Python server.

## Made by

[Ibeneme](https://github.com/Ibeneme) at [Boring Thinkers](https://www.boringthinkers.com), a software engineering studio.

## License

[MIT](LICENSE). To help, read [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, read [SECURITY.md](SECURITY.md).
