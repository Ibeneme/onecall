# templates: files copied into your project

The [commands](../bin/README.md) copy these files. Once copied, they are yours: change anything you like.

| File | Copied by | What it is |
|---|---|---|
| `OneCallScreen.jsx` | `init` and `new web` | A voice, video and chat screen for the web |
| `OneCallScreen.native.jsx` | `init` and `new expo` | The same screen for phones. It is saved as `OneCallScreen.jsx` |
| `onecall-server.mjs` | `init` and `new server` | A small server, with `TODO` where your own code goes |
| `onecall.env.example` | `init` and `new server` | The server's settings |
| `web/` | `new web` | The rest of a small React app: page, sign-in form, Tailwind and Vite settings |
| `nativewind/` | `init` and `new expo` | Settings that make Tailwind classes work in a phone app |
| `expo/App.js` | `new expo` | A sign-in form that opens the calling screen |

## The settings in onecall.env

| Setting | Meaning |
|---|---|
| `ONECALL_DEV_AUTH=1` | Test mode: anyone can sign in with any name. Remove it before going live |
| `PORT=3001` | The port the server listens on |
| `HOST=127.0.0.1` | Only this computer can connect. Use `0.0.0.0` to let phones on your Wi-Fi connect |

`onecall.env.example` is safe to share. Your own `onecall.env` may hold secrets, so keep it out of git. Projects made with `new` already do.

## Changing how it looks

There are no stylesheets to learn. Every colour and size is a [Tailwind CSS](https://tailwindcss.com) class, right on the element. To make the green buttons blue, find `bg-emerald-700` and change it to `bg-blue-700`.

Phone apps have no CSS, so [NativeWind](https://www.nativewind.dev) turns the same class names into phone styles. The web screen uses Tailwind 4. The phone screen uses Tailwind 3, because the stable NativeWind needs it.

## What to change first

1. In `onecall-server.mjs`, write `authenticate` so it checks your real users.
2. Replace the in-memory lists with your database.
3. Restyle `OneCallScreen.jsx`, or use it as a guide for your own screen.

The [server guide](../docs/server.md) shows how to do 1 and 2.
