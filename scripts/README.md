# scripts

## build-webview.js

```bash
npm run build
```

On phones, the call code runs inside a small web page ([why](../docs/react-native.md#how-it-works-in-expo-go)). This script makes that page: it takes `src/media.js`, adds the code that talks to the app, and saves the result as `src/webview.generated.js`.

Run it after every change to `src/media.js`, and commit both files. If you forget, `npm test` fails and tells you.

If you only use onecall, you never need this.
