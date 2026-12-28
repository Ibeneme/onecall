# Guides

New here? Start with the [installation guide](installation.md), then read the guide for your app.

1. [Installation](installation.md): every way to install, check, update and remove onecall
2. [Web](web.md): React and plain JavaScript
3. [React Native and Expo](react-native.md): phones, including Expo Go
4. [Server](server.md): sign-in, saving messages, and who can call whom
5. [Going live](production.md): what to do before real people use it
6. [Problems and fixes](troubleshooting.md)

## Words you will meet

| Word | Meaning |
|---|---|
| **Token** | Text that proves who a user is. Your app sends it, and your server checks it. |
| **User id** | The name your own app uses for a user, such as `ada` or `user_42`. |
| **Socket.IO** | Keeps a connection open between an app and the server, so the server can say "you have a call". |
| **WebRTC** | Built into browsers and phones. It carries the sound and picture. |
| **Signalling** | The messages two apps swap, through your server, to set up WebRTC. |
| **STUN server** | Tells an app its own public internet address. onecall uses a free one from Google by default. |
| **TURN server** | Relays the call when two apps cannot reach each other directly. |
