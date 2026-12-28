# Going live

Work through this list before real people use your app.

## 1. Turn off test sign-in

Write a real `authenticate` ([how](server.md#step-1-check-who-the-user-is)), then delete the `ONECALL_DEV_AUTH=1` line. Until both are done, either nobody can sign in, or anybody can sign in as anybody.

## 2. Use HTTPS

Browsers block the microphone and camera on plain `http://` pages. Put your server behind HTTPS and use `serverUrl="https://..."`. If you use nginx, let connections stay open:

```nginx
location /onecall/ {
  proxy_pass http://127.0.0.1:3001;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_read_timeout 60s;
}
```

## 3. Add a TURN server

Calls normally go directly between two people. Some mobile, office and hotel networks block that, and those calls fail with `media_connection_failed`. A TURN server fixes it by relaying the call. Video uses far more data than voice, so check the relay's data limits and prices.

You can rent one, or run the free [coturn](https://github.com/coturn/coturn). These are the main lines of `/etc/turnserver.conf`:

```text
listening-port=3478
realm=turn.example.com
use-auth-secret
static-auth-secret=PUT-A-LONG-RANDOM-SECRET-HERE
```

Open port 3478 (TCP and UDP) and UDP ports 49152 to 65535 in the firewall. Read coturn's own documentation before you expose it to the internet. Then:

```js
import { coturn, createOneCall } from 'onecall-kit/server';

createOneCall({
  // ...
  iceServers: coturn({ urls: ['stun:turn.example.com:3478', 'turn:turn.example.com:3478'], secret: process.env.TURN_SECRET }),
});
```

Each user gets their own password, which expires after 12 hours. Your secret never leaves the server.

Using a rented service? Pass its list, or a function that fetches one: `iceServers: async (userId) => [...]`.

## 4. Limit who can contact whom

Write [`canContact`](server.md#step-3-decide-who-can-contact-whom).

## 5. Use a real database

The generated server keeps messages in memory and forgets them when it restarts. See [Save messages](server.md#step-2-save-messages).

## 6. Run one server process

onecall keeps the list of active calls in memory. Two copies would not know about each other's users. Run one process, with no cluster mode and no second instance. Restarting it ends calls that are still connected.

## Privacy: what to tell your users

- Sound and video are encrypted between the two apps. A TURN relay cannot listen to or watch them.
- Someone who controls your server could interfere with how calls are set up, so do not promise end-to-end encryption.
- Messages are encrypted on the way to your server, but your server and database can read them.
- In a direct call, each person's app can see the other's IP address.
