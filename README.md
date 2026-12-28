# onecall

[![test](https://github.com/Ibeneme/onecall/actions/workflows/test.yml/badge.svg)](https://github.com/Ibeneme/onecall/actions/workflows/test.yml)

Add one-to-one voice calls, video calls and chat to your app. It works with **React**, **React Native** and **Expo, including Expo Go**, and uses a small **Node.js** server.

It is built on [Socket.IO](https://socket.io) and [WebRTC](https://webrtc.org). There is no media server to install, no API key and no paid service.

**What you get**

- Voice and video calls, with ringing sounds, mute, and a camera you can turn on mid-call
- Chat with history, typing indicators, read receipts and unread counts
- Online status for the people you choose
- Calls that survive a short connection drop
- Ready-made screens for web and phone, or a hook to build your own

- [Try it in five minutes](#try-it-in-five-minutes)
- [Add it to your own app](#add-it-to-your-own-app)
- [How it works](#how-it-works)
- [Write your own screen](#write-your-own-screen)
- [All the guides](#all-the-guides)

## Try it in five minutes

You need [Node.js](https://nodejs.org) 20.6 or newer. Check with `node --version`.

**1. Create a server and start it.**

```bash
npx github:Ibeneme/onecall new server my-server
cd my-server
npm start
```

You should see `onecall is running on http://127.0.0.1:3001`. Leave this window open.

**2. Open a second terminal window. Create a web app and start it.**

```bash
npx github:Ibeneme/onecall new web my-web
cd my-web
npm start
```

**3. Make a call.** Open the address it prints, usually http://localhost:5173, in two browser tabs. Sign in as `ada` in one and `ben` in the other. In Ada's tab, type `ben` and press **Call** or **Video call**. In Ben's tab, press **Accept**. Allow the microphone and camera when the browser asks.

Use headphones: two tabs on one computer can echo.

**On a phone instead?** Follow the [React Native and Expo guide](docs/react-native.md).

> The npm package named `onecall` is a different project. Always use `github:Ibeneme/onecall`. Inside your code, this package is called `onecall-kit`.

## Add it to your own app

Open a terminal in your project's folder and run:

```bash
npx github:Ibeneme/onecall init
```

It works out what kind of project you have, lists every change, and asks before making any. It never overwrites a file. Run it once in your app and once in your server project.

| Your project | What it adds |
|---|---|
| React | `OneCallScreen.jsx`, a working screen styled with Tailwind CSS |
| Expo | `OneCallScreen.jsx`, `react-native-webview`, NativeWind for styling, and microphone and camera permissions in `app.json` |
| React Native | The same, with the permissions in the Android and iOS project files |
| Node.js | `onecall-server.mjs` and `onecall.env.example` |

If something is not working, run `npx github:Ibeneme/onecall doctor`.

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

## Write your own screen

`OneCallScreen.jsx` is only an example. The hook behind it has everything you need:

```jsx
import { useOneCall } from 'onecall-kit/react'; // or 'onecall-kit/react-native'

function CallButton({ token }) {
  const { call, startCall, accept, end } = useOneCall({ serverUrl: 'http://localhost:3001', authToken: token });

  if (call?.incoming && call.state === 'ringing') return <button onClick={accept}>Answer {call.peer}</button>;
  if (call) return <button onClick={end}>Hang up</button>;
  return <button onClick={() => startCall('ben')}>Call Ben</button>;
}
```

Not using React? Use the client directly. See the [web guide](docs/web.md).

## All the guides

| Guide | Read it when |
|---|---|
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

## License

[MIT](LICENSE). To help, read [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, read [SECURITY.md](SECURITY.md).
