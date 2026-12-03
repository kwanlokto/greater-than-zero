// `npm start`: starts Metro for Notch Dev, the development build.
//
// Notch Dev opens http://localhost:8081 at launch. Before starting Metro, this points
// localhost:8081 on every phone adb can see (by cable or wireless debugging) at this
// computer, so the app finds Metro without being told where it is. Arguments are
// passed on to `expo start`.

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = '8081';

function findAdb() {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const sdkRoots = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.platform === 'win32' && process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    process.platform === 'darwin' && path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    process.platform === 'linux' && path.join(os.homedir(), 'Android', 'Sdk'),
  ].filter(Boolean);

  for (const root of sdkRoots) {
    const adb = path.join(root, 'platform-tools', exe);
    if (fs.existsSync(adb)) return adb;
  }
  return spawnSync('adb', ['version']).error ? null : 'adb';
}

function connectedPhones(adb) {
  const result = spawnSync(adb, ['devices'], { encoding: 'utf8' });
  if (result.status !== 0) return [];
  return result.stdout
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim().split(/\s+/))
    .filter(([serial, state]) => serial && state === 'device')
    .map(([serial]) => serial);
}

function reverseMetroPort() {
  const adb = findAdb();
  if (!adb) {
    console.warn(
      'adb not found, so Notch Dev can only reach Metro over Wi-Fi: pick this computer in its launcher.\n' +
        'Install Android SDK Platform-Tools, or set ANDROID_HOME, to have it connect by itself.\n',
    );
    return;
  }

  const phones = connectedPhones(adb);
  if (phones.length === 0) {
    console.warn(
      'No phone connected to adb. Plug one in, or pair it with wireless debugging, then run `npm start` again\n' +
        'to have Notch Dev connect by itself. Over Wi-Fi alone, pick this computer in its launcher.\n',
    );
    return;
  }

  for (const serial of phones) {
    const result = spawnSync(adb, ['-s', serial, 'reverse', `tcp:${PORT}`, `tcp:${PORT}`], { encoding: 'utf8' });
    if (result.status === 0) {
      console.log(`${serial}: localhost:${PORT} now reaches this computer.`);
    } else {
      console.warn(`${serial}: adb reverse failed: ${(result.stderr || result.stdout).trim()}`);
    }
  }
  console.log();
}

reverseMetroPort();

const expo = spawn(
  process.execPath,
  [require.resolve('expo/bin/cli'), 'start', '--dev-client', '--port', PORT, ...process.argv.slice(2)],
  { stdio: 'inherit', env: { ...process.env, APP_VARIANT: 'development' } },
);
expo.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
