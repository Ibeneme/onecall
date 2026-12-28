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
| `core.js` | The app's side of calls and messages: connecting, ringing, reconnecting. It does not touch sound or video |
| `media.js` | One WebRTC call: microphone, camera, speaker and connection. Also the ringing sounds |
| `client.js` | Joins `core.js` and `media.js` for browsers |
| `hook.js` | The React logic shared by web and phone |
| `react.js` | The hook for browsers |
| `react-native.js` | The hook for phones. Runs `media.js` inside a WebView, hidden until there is video |
| `webview.generated.js` | `media.js` as a web page, for that WebView. **Made by a script, so do not edit it** |
| `*.d.ts` | TypeScript types |

## How they fit together

```text
react.js ---------> hook.js            react-native.js ---> hook.js
   |                                        |
client.js --------> core.js            core.js <------------|
   |                                        |
media.js                               WebView running media.js
```

## Follow a call through the code

1. Ada's app runs `client.call('ben')` in `core.js`. It sends `call` to the server.
2. `actions.call` in `server.js` checks the limits, `canContact`, and that Ben is free. It sends `incoming` to all of Ben's devices.
3. Ben accepts. `accept` in `server.js` picks that one device, tells his others to stop ringing, and sends `accepted` to both apps.
4. Each app calls `openMedia` in `media.js`. Ada's app makes an **offer** and Ben's app replies with an **answer**. The server passes them on as `signal` events.
5. WebRTC connects and the state becomes `connected`.
6. Someone hangs up. `endCall` in `server.js` tells both, and `close` in `media.js` turns off the microphone and camera.

Every call sets up room for video from the start, even a voice call. That is why a camera can be turned on later without setting up the call again.

## If the internet drops

- **The server connection drops:** the call carries on. Socket.IO reconnects, the app names its call, and the server puts it back. After 15 seconds without a reconnect, the call ends.
- **The call itself drops:** the state becomes `reconnecting`, and the caller's app makes a new offer (an "ICE restart"). After 20 seconds it gives up.

## If you change something

- Changed `media.js`? Run `npm run build` to update the phone version. A test fails if you forget.
- `media.js` must not import anything, because it is copied into a web page as it is.
- Changed something public? Update the matching `.d.ts` file and the [guides](../docs/README.md).
