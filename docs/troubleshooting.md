# Problems and fixes

Start here. It checks your setup and tells you what to fix:

```bash
npx github:Ibeneme/onecall doctor
```

If your server is somewhere else, add its address: `doctor https://api.example.com`.

## Error codes

| Code | Meaning | What to do |
|---|---|---|
| `connection_failed` | The app cannot reach the server | Is the server running? Is `serverUrl` right? On a phone, do not use `localhost` |
| `unauthorized` | The server refused the token | Check `authenticate`. For testing, set `ONECALL_DEV_AUTH=1` |
| `offline` | The person you are calling is not connected | They must have the app open |
| `busy` | They are on another call | Try later |
| `in_call` | You are already in a call | Hang up first |
| `not_allowed` | `canContact` said no | Check that function |
| `rate_limited` | Too many calls or messages in a minute | Wait, or raise the limit |
| `media_connection_failed` | The two apps could not connect | Usually a strict network. [Add a TURN server](production.md#3-add-a-turn-server) |
| `microphone_lost` | The microphone was unplugged or taken by another app | Reconnect it and call again |
| `insecure_page` | The page is not `https://` or `localhost` | Browsers only allow the microphone and camera there |
| `connection_lost` | The internet dropped | It reconnects by itself |
| `timeout` | The server took over 10 seconds | Check the server's log |
| `not_supported` | You asked for history, but the server has no `loadMessages` | [Add it](server.md#step-2-save-messages) |
| `server_error` | One of your own functions threw an error | The server's log shows which |

## Common problems

**The microphone is blocked.** In a browser, click the icon beside the address and allow it. The page must be `https://` or `localhost`. On a phone, open Settings, find the app (or Expo Go) and allow the microphone.

**I do not hear ringing in the browser.** Click anywhere on the page once. Browsers block sound until you do. On an iPhone, check the mute switch.

**The other person cannot see me.** Check that your camera button is on, and that the browser or phone allows the camera. Only one app can use some cameras at a time.

**I hear an echo.** Two tabs on one computer hear each other. Use headphones.

**The call says connected, but there is no sound in my phone app.** Make sure your screen renders `{media}`. Check the volume, and the mute switch on an iPhone.

**It works on my Wi-Fi but not on mobile data.** You need a [TURN server](production.md#3-add-a-turn-server).

**My phone cannot reach the server.** Both must be on the same Wi-Fi, `HOST` must be `0.0.0.0` in `onecall.env`, and your computer's firewall must allow port 3001. Test it by opening `http://YOUR-COMPUTER-ADDRESS:3001/onecall/?EIO=4&transport=polling` in the phone's browser. You should see text starting with `0{`.

**"address already in use".** Something is already using port 3001, perhaps an earlier copy of the server. Stop it, or change `PORT` in `onecall.env`.

**Expo Go says the project is incompatible.** Update Expo Go from the App Store or Play Store.

**It connects twice in development.** React's StrictMode does this on purpose. It does not happen in production.
