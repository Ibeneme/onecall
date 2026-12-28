# React Native and Expo guide

onecall works in **Expo Go**, in Expo development builds and in plain React Native apps.

## Try it with Expo Go

You need [Node.js](https://nodejs.org), the **Expo Go** app on your phone, and your phone and computer on the **same Wi-Fi**.

**1. Create the server.**

```bash
npx github:Ibeneme/onecall new server my-server
```

**2. Let your phone reach it.** Open `my-server/onecall.env` and change `HOST=127.0.0.1` to:

```text
HOST=0.0.0.0
```

Only do this on Wi-Fi you trust. In test mode, anyone on that Wi-Fi can sign in as anyone.

**3. Start it,** and leave the window open:

```bash
cd my-server
npm start
```

**4. In a second terminal window, create the app and start it.**

```bash
npx github:Ibeneme/onecall new expo my-app
cd my-app
npm start
```

**5. Scan the QR code** with your phone. Sign in as `ada`.

**6. Call someone.** Sign in as `ben` on a second phone, or in the [web app](../README.md#try-it-in-five-minutes) on your computer. Then call `ben` from your phone, and allow the microphone when asked. For video, press **Video** and allow the camera too.

If it says it could not reach the server, open `App.js` and check `SERVER_URL`. It must be your **computer's** address on the Wi-Fi, such as `http://192.168.1.20:3001`. On a phone, `localhost` means the phone itself.

## Add it to an app you already have

In your app's folder:

```bash
npx github:Ibeneme/onecall init
```

Then show the example screen. The first line turns on the styling, so put it at the very top of your App file:

```jsx
import './global.css';
import OneCallScreen from './OneCallScreen';

<OneCallScreen serverUrl="http://192.168.1.20:3001" authToken="ada" />
```

For a plain React Native app, also run `npx pod-install`, then build the app again.

## Styling

The screen is styled with [NativeWind](https://www.nativewind.dev), which lets you use Tailwind class names in a phone app: `<Text className="text-lg text-red-700">`. `init` sets it up by adding `global.css`, `tailwind.config.js`, `babel.config.js` and `metro.config.js`.

- **Already had one of those files?** `init` keeps yours and tells you. Add the NativeWind lines from [its guide](https://www.nativewind.dev/docs/getting-started/installation).
- **Plain React Native?** You always need to add NativeWind to `babel.config.js` and `metro.config.js` yourself, using the same guide.
- **Styles not showing?** Restart with a clean cache: `npx expo start --clear`. Then check that your file matches a line under `content` in `tailwind.config.js`.

The hook does not need NativeWind. If you write your own screen, style it however you like.

## Write your own screen

```jsx
import { useOneCall } from 'onecall-kit/react-native';

function Calls() {
  const { media, call, startCall, end } = useOneCall({ serverUrl, authToken });
  return (
    <View>
      {media}
      {/* your buttons */}
    </View>
  );
}
```

**Always render `{media}`.** It plays the sound and shows the video. It is invisible until someone's camera is on, then it grows to fill the space around it, with your own picture in the corner. If you leave it out, or remove it during a call, there is no sound. Put it in a part of the app that stays on screen.

You do not need `localStream` or `remoteStream` on a phone. They are always `null`, because `media` shows the pictures for you.

Everything else is the same as [the React hook](web.md#4-make-it-yours).

## How it works in Expo Go

Phones need extra native code for WebRTC, and Expo Go does not include it. But a phone's built-in browser already has WebRTC. So onecall puts a tiny invisible browser (a `WebView`) in your app and runs the call there.

That brings some limits:

- **Calls need the app open.** The phone may stop the call when the app goes to the background, and cannot ring while it is closed.
- **You cannot choose between the earpiece and the speaker.** The phone decides.
- **Voice calls and chat have been tested in Expo Go on the iOS Simulator.** Video, Android and physical phones have not been tested yet, so try your own devices before you rely on it.

## Permissions

`init` adds these for you. If your Expo project uses `app.config.js` instead of `app.json`, add them yourself:

```js
ios: { infoPlist: {
  NSMicrophoneUsageDescription: 'Your microphone is used for calls.',
  NSCameraUsageDescription: 'Your camera is used for video calls.',
} },
android: { permissions: ['android.permission.CAMERA', 'android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS'] },
```
