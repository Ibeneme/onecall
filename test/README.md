# test: the automated tests

| Command | What it checks | Time |
|---|---|---|
| `npm test` | The server's rules, messages, and the `init` changes | About 2 seconds |
| `npm run types` | The TypeScript types | A few seconds |
| `npm run test:e2e` | 100 real calls between two Chrome windows | About a minute |

`test:e2e` needs Google Chrome. For a quick run, make fewer calls: `CALLS=5 npm run test:e2e`.

## unit.test.js

It starts a real server and connects small test clients. Among other things, it checks that:

- bad tokens are refused
- strangers cannot answer, end or listen in on a call
- only one of two devices can answer
- a call survives a short drop, and ends after a long one
- messages keep their order, and are saved once even if sent twice
- typing, unread counts and online status reach only the right people
- `init` never overwrites a file

## e2e.test.js

"End to end" means it uses the [demo](../demo/README.md) like a person would, by clicking its buttons. Chrome provides a pretend microphone and camera. It checks that:

- sound really arrives, by counting packets
- video plays on both sides, and turning a camera off really stops it
- both people hear ringing
- typing, read and unread labels appear
- the page that phones use for calls works
- a call survives losing the server connection
- after every call, no microphone or connection is left open
- memory does not keep growing

It prints how long calls took to connect. These calls are on one computer, so real networks will be slower.

## types.ts

It is never run. It only has to pass the TypeScript checker.

## On GitHub

All three run on every push. See `.github/workflows/test.yml`.
