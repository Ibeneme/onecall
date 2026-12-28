# Server guide

The server does four jobs: it checks who people are, rings them, passes on call setup details, and hands messages to your database. Sound and video never go through it.

## The smallest server

```js
import { createServer } from 'node:http';
import { createOneCall } from 'onecall-kit/server';

const server = createServer();

createOneCall({
  server,
  authenticate: async (token) => checkMyToken(token), // return the user's id
  saveMessage: async (message) => saveToMyDatabase(message),
});

server.listen(3001);
```

**Using Express?** Give onecall the HTTP server, not the Express app:

```js
const app = express();
const server = createServer(app);
createOneCall({ server, authenticate, saveMessage });
server.listen(3001); // not app.listen
```

## Step 1: check who the user is

`authenticate` receives the `authToken` your app sent. Return the user's id if it is good. Return nothing, or throw, to refuse. For example, with the `jsonwebtoken` package:

```js
import jwt from 'jsonwebtoken';

authenticate: async (token) => jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }).sub,
```

Never return the token itself in a real app. That would let anyone be anyone. The generated server only does this while `ONECALL_DEV_AUTH=1` is set.

## Step 2: save messages

This example uses the `pg` package and PostgreSQL. First create the table:

```sql
create table messages (
  id text primary key,
  sender text not null,
  recipient text not null,
  text text not null,
  at bigint not null
);
create index on messages (sender, recipient, at);
```

Then:

```js
saveMessage: ({ id, from, to, text, at }) => pool.query(
  'insert into messages values ($1, $2, $3, $4, $5) on conflict (id) do nothing',
  [id, from, to, text, at],
),

loadMessages: async ({ user, with: peer, before }) => {
  const { rows } = await pool.query(
    `select id, sender as "from", recipient as "to", text, at::float8 as at from messages
     where at < $3 and ((sender = $1 and recipient = $2) or (sender = $2 and recipient = $1))
     order by at desc limit 50`,
    [user, peer, before],
  );
  return rows.reverse(); // oldest first
},
```

`on conflict (id) do nothing` matters. If an app sends the same message twice after a bad connection, it is stored once. In MongoDB, use the message id as `_id` and ignore duplicate key errors.

A message is only delivered after `saveMessage` finishes, so nothing is shown and then lost.

### Unread counts

To count unread messages, remember when each person last read their messages from each other person:

```sql
create table reads (
  reader text, sender text, at bigint not null,
  primary key (reader, sender)
);
```

```js
saveRead: ({ reader, from, at }) => pool.query(
  `insert into reads values ($1, $2, $3)
   on conflict (reader, sender) do update set at = greatest(reads.at, excluded.at)`,
  [reader, from, at],
),

loadUnread: async (user) => {
  const { rows } = await pool.query(
    `select m.sender, count(*)::int as count from messages m
     left join reads r on r.reader = m.recipient and r.sender = m.sender
     where m.recipient = $1 and m.at > coalesce(r.at, 0) group by m.sender`,
    [user],
  );
  return Object.fromEntries(rows.map((row) => [row.sender, row.count]));
},
```

Without these, unread counts still work, but they start from zero each time the app opens.

## Step 3: decide who can contact whom

Without this, any signed-in user can call or message any other.

```js
canContact: async (from, to) => (await areFriends(from, to)) && !(await isBlocked(from, to)),
```

It runs before every call, message, read receipt and typing signal. It also decides who can see whether someone is online: Ada sees Ben's status only if `canContact('ada', 'ben')` allows it.

## All the options

| Option | Default | What it does |
|---|---|---|
| `server` | required | Your Node.js HTTP or HTTPS server |
| `authenticate(token)` | required | Returns the user's id |
| `saveMessage(message)` | required | Stores `{ id, from, to, text, at }` |
| `loadMessages({ user, with, before })` | none | Returns saved messages, oldest first |
| `loadUnread(user)` | none | Returns unread counts by sender, such as `{ ben: 2 }` |
| `saveRead({ reader, from, at })` | none | Stores that `reader` has read messages from `from` |
| `saveCall(call)` | none | Stores a finished call: `{ id, from, to, video, startedAt, answeredAt, endedAt, reason }`. `answeredAt` is `null` for missed calls |
| `canContact(from, to)` | allows all | Return `false` to refuse |
| `iceServers` | Google STUN | STUN and TURN servers. See [Going live](production.md) |
| `path` | `/onecall` | Address path. The app must use the same one |
| `origins` | `*` | Web pages allowed to connect, such as `['https://example.com']` |
| `callsPerMinute` | 10 | Limit for each user |
| `messagesPerMinute` | 60 | Limit for each user |
| `ringSeconds` | 30 | How long a call rings |
| `graceSeconds` | 15 | How long a call survives a lost connection |

Times are in milliseconds since 1970, the same as `Date.now()`.

`createOneCall` returns:

- `stats()`: how many connections and calls are open now
- `close()`: ends every call and closes the HTTP server
- `io`: the Socket.IO server underneath
