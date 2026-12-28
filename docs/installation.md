# Installation guide

This guide takes you from nothing to a working call, one step at a time. You do not need to have used onecall before.

**Which part do you need?**

| You want to | Go to |
|---|---|
| Just try it | [Way 1: ready-made projects](#way-1-ready-made-projects) |
| Add calls to an app you already have | [Way 2: add it to your project](#way-2-add-it-to-your-project) |
| Do every step yourself | [Way 3: install by hand](#way-3-install-by-hand) |
| Fix an installation that failed | [If something goes wrong](#if-something-goes-wrong) |

onecall always has **two parts**, and you need both:

- **The server** knows who is online and makes the other person's app ring.
- **The app** is what people see, on the web or on a phone.

Both come from the same npm package, [`onecall-kit`](https://www.npmjs.com/package/onecall-kit). The npm package called `onecall` is a different project.

## Before you start

| You need | Why | Check it |
|---|---|---|
| [Node.js](https://nodejs.org) 20.6 or newer | Runs the server and the install commands | `node --version` |
| A modern browser | To make calls on the web | |
| Headphones | Two tabs on one computer can echo | |
| The **Expo Go** app | Only to try it on a phone | |

npm comes with Node.js, so there is nothing else to install. You do not need an account or an API key.

**New to the terminal?** It is the app where you type commands. On a Mac, open **Terminal**. On Windows, open **PowerShell**. Type one command, press Enter, and wait for it to finish before typing the next. `cd my-server` means "go into the folder called my-server".

## Way 1: ready-made projects

### Step 1: create the server

```bash
npx onecall-kit new server my-server
```

If npm asks `Ok to proceed?`, type `y` and press Enter. This makes a folder called `my-server` with:

| File | What it is |
|---|---|
| `onecall-server.mjs` | Your server |
| `onecall.env` | Its settings. Keep this file private |
| `onecall.env.example` | A copy of the settings that is safe to share |
| `package.json` | The list of packages it uses |

### Step 2: start the server

```bash
cd my-server
npm start
```

You should see:

```text
onecall is running on http://127.0.0.1:3001
```

**Leave this window open.** Closing it stops the server.

### Step 3: create an app

Open a **second** terminal window.

**For the web:**

```bash
npx onecall-kit new web my-web
cd my-web
npm start
```

**For a phone, with Expo Go:**

```bash
npx onecall-kit new expo my-app
cd my-app
npm start
```

A phone needs one more change so it can reach your computer. In `my-server/onecall.env`, change `HOST=127.0.0.1` to `HOST=0.0.0.0`. Then stop the server with **Ctrl + C** and run `npm start` again. Your phone and computer must be on the same Wi-Fi. Only do this on Wi-Fi you trust, because anyone on it can sign in as anyone while you are testing.

### Step 4: make a call

1. Open the web address it prints, usually http://localhost:5173, in **two** browser tabs. On a phone, scan the QR code instead.
2. Sign in as `ada` in one and `ben` in the other.
3. In Ada's tab, type `ben` and press **Call** or **Video call**.
4. Allow the microphone, and the camera for video, when the browser asks.
5. In Ben's tab, press **Accept**.

You are now in a call. Next, read [After installing](#after-installing).

## Way 2: add it to your project

Open a terminal in the folder that holds your project's `package.json`, and run:

```bash
npx onecall-kit init
```

It works out what kind of project you have, shows every change, and asks `Make these changes? [y/N]`. **Nothing happens until you type `y`.** It never overwrites a file you already have.

Run it **twice**: once in your app's folder, and once in your server's folder. No server yet? Create one with [Way 1](#step-1-create-the-server).

It uses npm, pnpm, Yarn or Bun, whichever your project already uses.

### What it changes

| Your project | Installs | Adds or edits |
|---|---|---|
| **React** | `onecall-kit` | `OneCallScreen.jsx` |
| **Expo** | `onecall-kit`, `react-native-webview`, NativeWind and what it needs | `OneCallScreen.jsx`, styling files, and permissions in `app.json` |
| **React Native** | The same as Expo | `OneCallScreen.jsx`, styling files, and permissions in `AndroidManifest.xml` and `Info.plist` |
| **Node.js** | `onecall-kit` | `onecall-server.mjs` and `onecall.env.example` |

If your project has a `src` folder, `OneCallScreen.jsx` goes in there.

### Finish a React app

Show the screen somewhere in your app:

```jsx
import OneCallScreen from './OneCallScreen.jsx';

export default function App() {
  return <OneCallScreen serverUrl="http://localhost:3001" authToken="ada" />;
}
```

The screen is styled with Tailwind CSS 4. Without Tailwind it works, but looks plain. The [web guide](web.md#3-check-the-styling) shows how to add it.

### Finish an Expo app

The first line turns the styling on, so put it at the very top of your App file:

```jsx
import './global.css';
import OneCallScreen from './OneCallScreen';

export default function App() {
  return <OneCallScreen serverUrl="http://192.168.1.20:3001" authToken="ada" />;
}
```

Replace `192.168.1.20` with your **computer's** Wi-Fi address. On a phone, `localhost` means the phone itself.

| Computer | How to find its address |
|---|---|
| Mac | Run `ipconfig getifaddr en0` |
| Windows | Run `ipconfig` and look for **IPv4 Address** |
| Linux | Run `hostname -I` |

Then start with a clean cache:

```bash
npx expo start --clear
```

If you use `app.config.js` instead of `app.json`, [add the permissions yourself](react-native.md#permissions).

### Finish a React Native app without Expo

1. Do the same as for Expo above.
2. Add NativeWind to `babel.config.js` and `metro.config.js`, using [its guide](https://www.nativewind.dev/docs/getting-started/installation).
3. Install the iPhone parts, then build the app again:

```bash
npx pod-install
```

### Finish a Node.js server

Copy the example settings.

On a Mac or Linux:

```bash
cp onecall.env.example onecall.env
```

On Windows:

```powershell
copy onecall.env.example onecall.env
```

Then start it:

```bash
node --env-file=onecall.env onecall-server.mjs
```

Add `onecall.env` to your `.gitignore`, so it is never uploaded.

**Already have a server?** You do not need a second one. Add onecall to it, as shown in [Way 3](#the-server).

## Way 3: install by hand

### The server

```bash
npm install onecall-kit
```

With Express:

```js
import express from 'express';
import { createServer } from 'node:http';
import { createOneCall } from 'onecall-kit/server';

const app = express();
const server = createServer(app);

createOneCall({
  server,
  authenticate: async (token) => checkMyToken(token), // return the user's id
  saveMessage: async (message) => saveToMyDatabase(message),
});

server.listen(3001); // not app.listen
```

`checkMyToken` and `saveToMyDatabase` are functions you write. The [server guide](server.md) has full examples.

onecall uses `import`. If Node.js says `Cannot use import statement outside a module`, add `"type": "module"` to your `package.json`, or name the file with `.mjs` at the end.

### A React app

```bash
npm install onecall-kit
```

```jsx
import { useOneCall } from 'onecall-kit/react';
```

### An Expo app

```bash
npm install onecall-kit
npx expo install react-native-webview
```

```jsx
import { useOneCall } from 'onecall-kit/react-native';
```

Then [add the permissions](react-native.md#permissions), and always render `{media}` from the hook. Without it there is no sound.

### A React Native app without Expo

```bash
npm install onecall-kit react-native-webview
npx pod-install
```

Add these inside `<manifest>` in `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
```

Add these inside the last `<dict>` in `ios/YourApp/Info.plist`:

```xml
<key>NSMicrophoneUsageDescription</key>
<string>Your microphone is used for calls.</string>
<key>NSCameraUsageDescription</key>
<string>Your camera is used for video calls.</string>
```

Build the app again after changing permissions.

### Plain JavaScript

```bash
npm install onecall-kit
```

```js
import { OneCall } from 'onecall-kit';

const client = await OneCall.connect({ serverUrl: 'http://localhost:3001', authToken: 'ada' });
```

You need a tool that bundles npm packages, such as [Vite](https://vite.dev).

### Other package managers

| Tool | Install | Run a command |
|---|---|---|
| npm | `npm install onecall-kit` | `npx onecall-kit init` |
| pnpm | `pnpm add onecall-kit` | `pnpm dlx onecall-kit init` |
| Yarn | `yarn add onecall-kit` | `yarn dlx onecall-kit init` (Yarn 2 or newer) |
| Bun | `bun add onecall-kit` | `bunx onecall-kit init` |

## Server settings

These are in `onecall.env`. Restart the server after changing one.

| Setting | Starts as | What it does |
|---|---|---|
| `ONECALL_DEV_AUTH` | `1` | Test sign-in: anyone can be anyone. **Remove it before real people use your app** |
| `PORT` | `3001` | The number at the end of the server's address |
| `HOST` | `127.0.0.1` | Who can connect. `127.0.0.1` is this computer only. `0.0.0.0` lets in phones on your Wi-Fi |

## Check your installation

With the server running, open another terminal in your project's folder:

```bash
npx onecall-kit doctor
```

When everything is right, each line starts with `ok`:

```text
ok    Node.js 22.23.1
ok    onecall-kit is installed (Node.js server project)
ok    A onecall server answers at http://localhost:3001
```

A line that starts with `FAIL` has the fix written below it. If your server is somewhere else, add its address:

```bash
npx onecall-kit doctor https://api.example.com
```

## If something goes wrong

| What you see | What to do |
|---|---|
| `command not found: npx`, or `npx is not recognized` | Install [Node.js](https://nodejs.org), then open a **new** terminal window |
| `No package.json here` | You are in the wrong folder. Use `cd` to go into your project |
| `my-server already exists` | Choose another name, or delete the old folder if you do not need it |
| `EADDRINUSE` | Something already uses port 3001, perhaps an older copy of the server. Stop it, or change `PORT` |
| `onecall.env: not found` | Copy `onecall.env.example` to `onecall.env` |
| `authenticate is not set up` | Test sign-in is off, and you have not written `authenticate` yet. See the [server guide](server.md#step-1-check-who-the-user-is) |
| `ENOSPC` | Your disk is full. Free some space, then run the command again |
| The app says `connection_failed` | Start the server and check `serverUrl`. On a phone, use your computer's Wi-Fi address |
| The phone still cannot connect | Set `HOST=0.0.0.0`, restart the server, use the same Wi-Fi, and let Node.js through your computer's firewall |
| The browser never asks for the microphone | The page must be `https://` or `localhost` |
| The phone screen has no styling | Import `global.css` on the first line of your App file, then run `npx expo start --clear` |

There are more in [Problems and fixes](troubleshooting.md). Still stuck? [Open an issue](https://github.com/Ibeneme/onecall/issues) with what `doctor` printed. Remove any private addresses or tokens first.

## Update to a new version

Run this in your app **and** in your server, so both have the same version:

```bash
npm install onecall-kit@latest
```

`OneCallScreen.jsx` is yours, so updating never changes it. To get a newer example screen, rename yours, run `npx onecall-kit init` again, and copy across what you want.

**Coming from 0.2.0?** In React Native, change `{audio}` to `{media}`, or calls will be silent. Add the camera permission. The error code `audio_connection_failed` is now `media_connection_failed`.

## Remove it

```bash
npm uninstall onecall-kit
```

Then delete `OneCallScreen.jsx` from your app, and `onecall-server.mjs`, `onecall.env` and `onecall.env.example` from your server.

## After installing

1. **[Server guide](server.md)**: add real sign-in, and save messages in a database. The example server forgets everything when it restarts.
2. **[Web](web.md)** or **[React Native and Expo](react-native.md)**: build your own screen.
3. **[Going live](production.md)**: read this before real people use it. You need `https://` and a TURN server.
