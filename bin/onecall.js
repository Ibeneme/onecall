#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
// ONECALL_PACKAGE lets the tests install a local build.
const PACKAGE = process.env.ONECALL_PACKAGE ?? `onecall-kit@github:Ibeneme/onecall#v${version}`;
const WHY = {
  NSMicrophoneUsageDescription: 'Your microphone is used for calls.',
  NSCameraUsageDescription: 'Your camera is used for video calls.',
};
const ANDROID = ['android.permission.CAMERA', 'android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS'];
const HELP = `Usage:
  onecall init [--yes]                    Add calls to the project in this folder
  onecall new <server|web|expo> <folder>  Create a ready-to-run project
  onecall doctor [server url]             Find setup problems`;

const template = (name) => readFileSync(new URL(`../templates/${name}`, import.meta.url), 'utf8');
const lanAddress = () => Object.values(networkInterfaces()).flat()
  .find((a) => a.family === 'IPv4' && !a.internal)?.address ?? 'localhost';

function editAppJson(text) {
  const json = JSON.parse(text);
  const expo = json.expo ?? json;
  const info = ((expo.ios ??= {}).infoPlist ??= {});
  for (const [key, why] of Object.entries(WHY)) info[key] ??= why;
  expo.android ??= {};
  expo.android.permissions = [...new Set([...(expo.android.permissions ?? []), ...ANDROID])];
  return `${JSON.stringify(json, null, 2)}\n`;
}
function editManifest(text) {
  const lines = ANDROID.filter((p) => !text.includes(`"${p}"`)).map((p) => `\n    <uses-permission android:name="${p}" />`);
  return text.replace(/<manifest[^>]*>/, (tag) => tag + lines.join(''));
}
function editPlist(text) {
  const lines = Object.entries(WHY).filter(([key]) => !text.includes(key)).map(([key, why]) => `\t<key>${key}</key>\n\t<string>${why}</string>\n`);
  return lines.length ? text.replace(/<\/dict>\s*<\/plist>\s*$/, `${lines.join('')}</dict>\n</plist>\n`) : text;
}

/** Works out every change without making any. `files` holds the new content of each file. */
export function makePlan(dir) {
  const has = (file) => existsSync(join(dir, file));
  if (has('pubspec.yaml')) throw new Error('Flutter is not supported yet.');
  if (!has('package.json')) throw new Error(`No package.json here. Open your project's folder first, or create a project:\n\n${HELP}`);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json')));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };

  const manager = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn'
    : has('bun.lock') || has('bun.lockb') ? 'bun' : 'npm';
  const add = manager === 'npm' ? ['npm', 'install', '--no-audit', '--no-fund'] : [manager, 'add'];
  const plan = { type: '', commands: [[...add, PACKAGE]], files: [], notes: [] };
  const create = (from, to) => plan.files.push({ to, action: has(to) ? 'keep' : 'create', content: template(from) });
  const edit = (to, change) => {
    const before = readFileSync(join(dir, to), 'utf8');
    const content = change(before);
    if (content !== before) plan.files.push({ to, action: 'edit', content });
  };
  const src = has('src') ? 'src' : '.';
  const addNativeWind = (configs) => {
    plan.commands[0].push('nativewind@^4.2.7', 'tailwindcss@^3.4.17'); // NativeWind 4 needs Tailwind 3
    const names = ['tailwind.config.js', 'global.css', ...configs];
    for (const name of names) create(`nativewind/${name}`, name);
    const kept = names.filter(has);
    if (kept.length) plan.notes.push(`You already have ${kept.join(', ')}. Add NativeWind to it: https://www.nativewind.dev/docs/getting-started/installation`);
    plan.notes.push("Add this as the first line of your App file: import './global.css';");
  };

  if (deps.expo) {
    plan.type = 'Expo';
    const extras = deps.nativewind ? [] : ['react-native-reanimated', 'react-native-worklets', 'react-native-safe-area-context', 'babel-preset-expo'];
    plan.commands.push(['npx', 'expo', 'install', 'react-native-webview', ...extras]);
    create('OneCallScreen.native.jsx', join(src, 'OneCallScreen.jsx'));
    if (!deps.nativewind) addNativeWind(['babel.config.js', 'metro.config.js']);
    if (has('app.json')) edit('app.json', editAppJson);
    else plan.notes.push('Add the microphone and camera permissions to your app config. See docs/react-native.md.');
  } else if (deps['react-native']) {
    plan.type = 'React Native';
    plan.commands[0].push('react-native-webview');
    if (!deps.nativewind) {
      plan.commands[0].push('react-native-reanimated', 'react-native-worklets', 'react-native-safe-area-context');
      addNativeWind([]);
      plan.notes.push('Finish the NativeWind setup in babel.config.js and metro.config.js: https://www.nativewind.dev/docs/getting-started/installation');
    }
    create('OneCallScreen.native.jsx', join(src, 'OneCallScreen.jsx'));
    const manifest = join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
    if (has(manifest)) edit(manifest, editManifest);
    const app = has('ios') && readdirSync(join(dir, 'ios')).find((name) => has(join('ios', name, 'Info.plist')) && !/Tests$|^Pods$/.test(name));
    if (app) edit(join('ios', app, 'Info.plist'), editPlist);
    plan.notes.push('Run `npx pod-install`, then rebuild the app.');
  } else if (deps.react) {
    plan.type = 'React';
    create('OneCallScreen.jsx', join(src, 'OneCallScreen.jsx'));
    if (!deps.tailwindcss) plan.notes.push('The screen is styled with Tailwind CSS 4, which this project does not have yet. It works without it, but looks plain. To add it: https://tailwindcss.com/docs/installation');
  } else {
    plan.type = 'Node.js server';
    create('onecall-server.mjs', 'onecall-server.mjs');
    create('onecall.env.example', 'onecall.env.example');
    plan.notes.push('Copy onecall.env.example to onecall.env, then run:\n  node --env-file=onecall.env onecall-server.mjs');
  }
  if (plan.type !== 'Node.js server') {
    plan.notes.push('Show the screen: <OneCallScreen serverUrl="http://YOUR-SERVER:3001" authToken={token} />');
  }
  return plan;
}

export function writeFiles(dir, files) {
  for (const { to, action, content } of files) {
    if (action === 'keep') continue;
    mkdirSync(dirname(join(dir, to)), { recursive: true });
    writeFileSync(join(dir, to), content);
  }
}

function run(command, cwd) {
  const [bin, ...args] = command;
  const { status } = spawnSync(bin, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (status !== 0) throw new Error(`This command failed: ${command.join(' ')}`);
}

function apply(dir, plan) {
  for (const command of plan.commands) run(command, dir);
  writeFiles(dir, plan.files);
}

async function init(dir, yes) {
  const plan = makePlan(dir);
  console.log(`Found a ${plan.type} project. Planned changes:`);
  for (const command of plan.commands) console.log(`  run     ${command.join(' ')}`);
  for (const f of plan.files) console.log(`  ${f.action.padEnd(7)} ${f.to}${f.action === 'keep' ? ' (already exists)' : ''}`);
  if (!yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('Make these changes? [y/N] ');
    rl.close();
    if (!/^y(es)?$/i.test(answer.trim())) return console.log('Nothing changed.');
  }
  apply(dir, plan);
  console.log(`\nDone. Next:\n${plan.notes.join('\n')}`);
}

function create(kind, folder) {
  // Only plain names, because Windows runs these commands through a shell.
  if (!['server', 'web', 'expo'].includes(kind) || !/^[\w-][\w.-]*$/.test(folder ?? '')) throw new Error(HELP);
  const dir = resolve(folder);
  if (existsSync(dir)) throw new Error(`${folder} already exists. Choose another name.`);
  const name = basename(dir).toLowerCase();
  const start = (pkg, files) => {
    mkdirSync(dir);
    writeFileSync(join(dir, 'package.json'), `${JSON.stringify({ name, private: true, type: 'module', ...pkg }, null, 2)}\n`);
    writeFileSync(join(dir, '.gitignore'), 'node_modules/\ndist/\n*.env\n');
    for (const [to, content] of Object.entries(files)) writeFileSync(join(dir, to), content);
  };

  if (kind === 'expo') {
    run(['npx', '--yes', 'create-expo-app@latest', folder, '--template', 'blank'], process.cwd());
    writeFileSync(join(dir, 'App.js'), template('expo/App.js').replace('__HOST__', lanAddress()));
  } else if (kind === 'web') {
    start({
      scripts: { start: 'vite', build: 'vite build' },
      dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
      devDependencies: { vite: '^8.0.0', '@vitejs/plugin-react': '^6.0.0', tailwindcss: '^4.3.0', '@tailwindcss/vite': '^4.3.0' },
    }, Object.fromEntries(['index.html', 'main.jsx', 'styles.css', 'vite.config.js'].map((f) => [f, template(`web/${f}`)])));
  } else {
    start({ scripts: { start: 'node --env-file=onecall.env onecall-server.mjs' } }, { 'onecall.env': template('onecall.env.example') });
  }
  apply(dir, makePlan(dir));
  console.log(`\nDone. Start it with:\n\n  cd ${folder}\n  npm start\n`);
  if (kind === 'expo') console.log('Your phone also needs the server: set HOST=0.0.0.0 in its onecall.env.\n');
}

async function doctor(dir, url = 'http://localhost:3001') {
  const checks = [];
  const [major, minor] = process.versions.node.split('.').map(Number);
  checks.push([major > 20 || (major === 20 && minor >= 6), `Node.js ${process.versions.node}`, 'Install Node.js 20.6 or newer.']);
  try {
    const plan = makePlan(dir);
    checks.push([existsSync(join(dir, 'node_modules', 'onecall-kit')), `onecall-kit is installed (${plan.type} project)`, 'Run: npx github:Ibeneme/onecall init']);
    for (const f of plan.files) if (f.action === 'edit') checks.push([false, `Microphone and camera permission in ${f.to}`, 'Run init again to add it.']);
    if (existsSync(join(dir, 'onecall.env')) && /^ONECALL_DEV_AUTH=1/m.test(readFileSync(join(dir, 'onecall.env'), 'utf8'))) {
      console.log('note  Test sign-in is on. Turn it off before real people use this server.');
    }
  } catch (error) {
    checks.push([false, 'A supported project in this folder', error.message.split('\n')[0]]);
  }
  const running = await fetch(new URL('/onecall/?EIO=4&transport=polling', url), { signal: AbortSignal.timeout(5000) })
    .then(async (res) => res.ok && (await res.text()).startsWith('0{')).catch(() => false);
  checks.push([running, `A onecall server answers at ${url}`, 'Start the server, or pass its address: onecall doctor http://...']);
  for (const [ok, name, fix] of checks) console.log(ok ? `ok    ${name}` : `FAIL  ${name}\n      ${fix}`);
  if (checks.some(([ok]) => !ok)) process.exitCode = 1;
}

async function main([command, ...args]) {
  if (command === 'init') return init(process.cwd(), args.includes('--yes'));
  if (command === 'doctor') return doctor(process.cwd(), args[0]);
  if (command === 'new') return create(args[0], args[1]);
  console.log(HELP);
  process.exitCode = command ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
