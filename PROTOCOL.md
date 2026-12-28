# Protocol, version 1

Read this if you are writing a client or server in another language. If you use the JavaScript library, you do not need it.

Everything is a [Socket.IO](https://socket.io) event, by default on the path `/onecall`. Times are milliseconds since 1970.

## Sign in

The client connects with this `auth` value:

```json
{ "v": 1, "token": "...", "resume": "call id, only if a call was in progress" }
```

The server replies with a `ready` event, `{ userId }`. If it refuses, the client gets `connect_error` with `data.code` set to `unauthorized` or `unsupported_version`.

## Client to server

The server acknowledges every event except `signal`. A failure is `{ error: "code" }`.

| Event | Data | Acknowledged with | Errors |
|---|---|---|---|
| `call` | `{ to, video }` | `{ callId }` | `invalid_user`, `not_allowed`, `offline`, `busy`, `in_call`, `rate_limited` |
| `accept` | `{ callId }` | `{}` | `call_not_found` |
| `end` | `{ callId }` | `{}` | |
| `signal` | `{ callId, data }` | not needed | |
| `message` | `{ to, text, clientId }` | `{ message }` | `invalid_user`, `invalid_text`, `invalid_client_id`, `not_allowed`, `rate_limited` |
| `history` | `{ with, before }` | `{ messages }` | `invalid_user`, `not_supported`, `rate_limited` |
| `read` | `{ from }` | `{}` | `invalid_user`, `not_allowed`, `rate_limited` |
| `unread` | `{}` | `{ unread }`, such as `{ ben: 2 }` | `rate_limited` |
| `typing` | `{ to }` | `{}` | `invalid_user`, `rate_limited` |
| `watch` | `{ users }`, up to 200. Replaces the last list | `{ online }`, such as `{ ben: true }` | `invalid_user`, `rate_limited` |

Any event can also fail with `server_error`. `end` rejects, cancels or hangs up, depending on who sends it and when.

`clientId` is up to 64 letters, numbers, `-` or `_`. Sending the same one again returns the first message and does not deliver it twice. The server remembers ids for about 10 minutes. After that, the database's unique message id prevents duplicates.

## Server to client

| Event | Data | Meaning |
|---|---|---|
| `ready` | `{ userId }` | Signed in |
| `incoming` | `{ callId, from, video }` | Someone is calling. Sent again if the user reconnects while it rings |
| `accepted` | `{ callId, iceServers }` | Open the media connection. If it is already open, renegotiate |
| `signal` | `{ callId, data }` | From the other person in the call |
| `ended` | `{ callId, reason }` | `hangup`, `rejected`, `cancelled`, `no_answer`, `answered_elsewhere`, `connection_lost`, `server_closed` or `error` |
| `message` | `{ id, from, to, text, at }` | A new message. Also sent to the sender's other devices |
| `read` | `{ by, peer, at }` | `by` has read the messages from `peer`. Sent to both |
| `typing` | `{ from }` | Someone is typing to you. Hide it after about 4 seconds |
| `presence` | `{ user, online }` | A watched user came online, or has been gone for 3 seconds |

After reconnecting, send `watch` again. The server does not remember it.

## Signals

Only the caller makes offers, so the two sides never collide. `data` is one of:

| Data | From | Meaning |
|---|---|---|
| `{ offer, n, camera }` | caller | An SDP offer with one audio and one video line, even for voice calls. `n` counts up |
| `{ answer, n, camera }` | callee | The answer to offer `n`. The caller ignores answers to older offers |
| `{ camera }` | both | `true` or `false`: whether the sender's camera is on |
| `{ candidate }` | both | An ICE candidate |
| `{ restart: true }` | callee | Please send a new offer |

## Reconnecting

If a socket in a call disconnects, the server waits 15 seconds. The client reconnects with `resume` set to the call id. The server sends `accepted` again, and the two sides renegotiate, because signals may have been missed. If the call is over, the server sends `ended`.
