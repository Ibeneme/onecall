# demo: try onecall from this folder

One command starts a web app and a server together.

```bash
git clone https://github.com/Ibeneme/onecall.git
cd onecall
npm install
npm run demo
```

Open http://localhost:5173. Follow the links to open **Ada** and **Ben** in two tabs, then call `ben` from Ada's tab.

| File | What it does |
|---|---|
| `index.html` | The page |
| `main.jsx` | Reads the name from the address (`?user=ada`) and shows the example screen |
| `vite.config.js` | Runs the web app with [Vite](https://vite.dev), and adds a onecall server to it |

The demo uses the real screen from [`templates/`](../templates/README.md) and the real code from [`src/`](../src/README.md). When you edit a screen or hook, the page updates by itself. After editing `server.js`, restart the demo.

It is for your own computer only: anyone can sign in as anyone, and messages disappear when it stops. The [browser test](../test/README.md) uses it too.
