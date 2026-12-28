# bin: the commands

`onecall.js` is the program that runs when you type `npx github:Ibeneme/onecall`.

## init

```bash
npx github:Ibeneme/onecall init
```

Adds onecall to the project in the current folder.

1. It reads `package.json` to see whether this is an Expo, React Native, React or Node.js project.
2. It looks for a lock file, to use the same package manager as you: npm, pnpm, Yarn or Bun.
3. It lists each command it will run, and each file it will create, edit or keep.
4. It asks `Make these changes? [y/N]`. Nothing happens until you type `y`.

Add `--yes` to skip the question. It is safe to run twice: existing files are kept, and permissions are added once.

## new

```bash
npx github:Ibeneme/onecall new server my-server
npx github:Ibeneme/onecall new web my-web
npx github:Ibeneme/onecall new expo my-app
```

Creates a new folder with a project that is ready for `npm start`. It stops if the folder already exists.

## doctor

```bash
npx github:Ibeneme/onecall doctor
npx github:Ibeneme/onecall doctor https://api.example.com
```

Checks your Node.js version, the installation, microphone and camera permissions, and whether the server answers. It changes nothing.

## For contributors

`makePlan(dir)` works out every change and returns it as data. `writeFiles` carries it out. Keeping them apart is what lets the tool show you the plan first, and lets the tests check it.

To try the commands with your local copy instead of GitHub's:

```bash
npm pack
export ONECALL_PACKAGE="$PWD/onecall-kit-0.2.0.tgz"
node bin/onecall.js new web my-test
```
