# src: the library

This is the code your app imports.

| You write | It loads |
|---|---|
| `import { OneCall } from 'onecall-kit'` | `client.js` |
| `import { useOneCall } from 'onecall-kit/react'` | `react.js` |
| `import { useOneCall } from 'onecall-kit/react-native'` | `react-native.js` |
| `import { createOneCall } from 'onecall-kit/server'` | `server.js` |

## The files

| File | What it does |
|---|---|
| `server.js` | Checks sign-in, rings people, passes on call setup details and handles messages |
| `core.js` | The app's side of calls and messages: connecting, ringing, reconnecting. It does not touch audio |
| `audio.js` | One WebRTC audio call: microphone, speaker and connection |
| `client.js` | Joins `core.js` and `audio.js` for browsers |
| `hook.js` | The React logic shared by web and phone |
| `react.js` | The hook for browsers |
| `react-native.js` | The hook for phones. Runs `audio.js` inside a hidden WebView |
| `webview.generated.js` | `audio.js` as a web page, for that WebView. **Made by a script, so do not edit it** |
| `*.d.ts` | TypeScript types |

## How they fit together

```text
react.js ---------> hook.js            react-native.js ---> hook.js
   |                                        |
client.js --------> core.js            core.js <------------|
   |                                        |
audio.js                               hidden WebView running audio.js
```

## Follow a call through the code

1. Ada's app runs `client.call('ben')` in `core.js`. It sends `call` to the server.
2. `actions.call` in `server.js` checks the limits, `canContact`, and that Ben is free. It sends `incoming` to all of Ben's devices.
3. Ben accepts. `accept` in `server.js` picks that one device, tells his others to stop ringing, and sends `accepted` to both apps.
4. Each app calls `openAudio` in `audio.js`. Ada's app makes an **offer** and Ben's app replies with an **answer**. The server passes them on as `signal` events.
5. WebRTC connects and the state becomes `connected`.
6. Someone hangs up. `endCall` in `server.js` tells both, and `close` in `audio.js` turns off the microphone.

## If the internet drops

- **The server connection drops:** the audio carries on. Socket.IO reconnects, the app names its call, and the server puts it back. After 15 seconds without a reconnect, the call ends.
- **The audio drops:** the state becomes `reconnecting`, and the caller's app makes a new offer (an "ICE restart"). After 20 seconds it gives up.

## If you change something

- Changed `audio.js`? Run `npm run build` to update the phone version. A test fails if you forget.
- `audio.js` must not import anything, because it is copied into a web page as it is.
- Changed something public? Update the matching `.d.ts` file and the [guides](../docs/README.md).
