/**
 * npm run release: builds dist/enso-<version>.apk, signed with your own key, then
 * inspects the finished file and refuses it if it could reach the network, be
 * backed up by Google, be debugged, or asks for a permission not listed here.
 *
 * Works on Windows, macOS and Linux. Options (environment variables):
 *   ENSO_KEYSTORE            the key's file; default ~/.enso/enso-release.jks
 *   ENSO_KEYSTORE_PASSWORD   asked for if not set; never written to disk
 *   ENSO_ABIS                default arm64-v8a, every phone since about 2017
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = path.join(ROOT, 'android');
const WINDOWS = process.platform === 'win32';
const EXE = WINDOWS ? '.exe' : '';
const PACKAGE = 'app.enso.journal';

const ALLOWED_PERMISSIONS = new Set([
  'android.permission.USE_BIOMETRIC', // the lock
  'android.permission.USE_FINGERPRINT', // the same, on older phones
  'android.permission.VIBRATE', // the soft tap
  'android.permission.POST_NOTIFICATIONS', // the reminder; asked for only when it is turned on
  'android.permission.RECEIVE_BOOT_COMPLETED', // the reminder, after the phone restarts
  'android.permission.DETECT_SCREEN_CAPTURE', // comes with expo-screen-capture; grants nothing to read
  `${PACKAGE}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, // AndroidX, private to the app itself
]);

class Stop extends Error {}

function run(command, args, { env = {}, quiet = false, cwd = ROOT } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw new Stop(`could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Stop(`${path.basename(command)} failed.${quiet ? `\n${result.stdout}${result.stderr}` : ''}`);
  return result.stdout ?? '';
}

const firstExisting = (candidates, ...parts) => candidates.filter(Boolean).find((dir) => existsSync(path.join(dir, ...parts)));

function findTools() {
  const { env } = process;
  const jdk = firstExisting(
    [
      env.JAVA_HOME,
      path.join(env.ProgramFiles ?? '', 'Android', 'Android Studio', 'jbr'),
      '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
      '/usr/lib/jvm/default-java',
      '/usr/lib/jvm/java-21-openjdk-amd64',
    ],
    'bin',
    `keytool${EXE}`,
  );
  if (!jdk) throw new Stop('no Java found. Install Android Studio, or set JAVA_HOME to a JDK 17 or newer.');
  const sdk = firstExisting(
    [env.ANDROID_HOME, env.ANDROID_SDK_ROOT, path.join(env.LOCALAPPDATA ?? '', 'Android', 'Sdk'), path.join(homedir(), 'Library/Android/sdk'), path.join(homedir(), 'Android/Sdk')],
    'build-tools',
  );
  if (!sdk) throw new Stop('no Android SDK found. Set ANDROID_HOME to it.');
  const newest = readdirSync(path.join(sdk, 'build-tools'))
    .filter((name) => /^\d+\.\d+\.\d+$/.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .at(-1);
  if (!newest) throw new Stop('the Android SDK has no build-tools. Add them in Android Studio > SDK Manager.');
  const buildTools = path.join(sdk, 'build-tools', newest);
  return {
    jdk,
    sdk,
    java: path.join(jdk, 'bin', `java${EXE}`),
    keytool: path.join(jdk, 'bin', `keytool${EXE}`),
    aapt2: path.join(buildTools, `aapt2${EXE}`),
    apksigner: path.join(buildTools, 'lib', 'apksigner.jar'),
  };
}

/** Reads a line without showing it. */
function askHidden(question) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Stop('set ENSO_KEYSTORE_PASSWORD, or run this in a terminal so it can ask.');
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.resume();
  return new Promise((resolve, reject) => {
    let typed = '';
    const finish = (settle) => {
      stdin.off('data', read);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      settle();
    };
    const read = (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish(() => resolve(typed));
        if (char === '\u0003') return finish(() => reject(new Stop('stopped.')));
        typed = char === '\b' || char === '\u007f' ? typed.slice(0, -1) : typed + char;
      }
    };
    stdin.on('data', read);
  });
}

async function openKey({ keytool }) {
  const file = path.resolve(process.env.ENSO_KEYSTORE || path.join(homedir(), '.enso', 'enso-release.jks'));
  let password = process.env.ENSO_KEYSTORE_PASSWORD;
  const isNew = !existsSync(file);
  if (isNew) {
    console.log(`\nThere is no signing key at ${file} yet, so one will be made.`);
    console.log('Android installs an update only if it is signed with the same key. Keep a copy of');
    console.log('this file and its password somewhere safe: without them, the next version means');
    console.log('uninstalling Ensō, which erases the journal on the phone.\n');
    if (!password) {
      password = await askHidden('A password for the key (6 characters or more): ');
      if (password.length < 6) throw new Stop('that is too short. Nothing was made.');
      if ((await askHidden('Once more: ')) !== password) throw new Stop('those two were different. Nothing was made.');
    }
  } else if (!password) {
    password = await askHidden('Password of your signing key: ');
  }

  const env = { ENSO_KEYSTORE: file, ENSO_KEYSTORE_PASSWORD: password };
  const store = ['-keystore', file, '-storepass:env', 'ENSO_KEYSTORE_PASSWORD', '-alias', 'enso'];
  if (isNew) {
    mkdirSync(path.dirname(file), { recursive: true });
    run(keytool, ['-genkeypair', ...store, '-storetype', 'PKCS12', '-keyalg', 'RSA', '-keysize', '4096', '-validity', '36500', '-dname', 'CN=Enso'], { env, quiet: true });
    console.log(`Made ${file}`);
  }
  // A wrong password should show now, not at the end of a long build.
  try {
    run(keytool, ['-list', ...store], { env, quiet: true });
  } catch {
    throw new Stop(`${file} can't be opened with that password.`);
  }
  return env;
}

/** Problems with the finished file, as the phone will see it. */
function inspect(apk, { aapt2, java, apksigner }) {
  const problems = [];
  const manifest = run(aapt2, ['dump', 'xmltree', '--file', 'AndroidManifest.xml', apk], { quiet: true });
  const badging = run(aapt2, ['dump', 'badging', apk], { quiet: true });
  const signature = run(java, ['-jar', apksigner, 'verify', '--print-certs', apk], { quiet: true });
  const attribute = (name) => new RegExp(`android:${name}\\([^)]*\\)=(\\S+)`).exec(manifest)?.[1];

  const permissions = [...badging.matchAll(/^uses-permission(?:-sdk-\d+)?: name='([^']+)'/gm)].map((match) => match[1]);
  for (const name of permissions) if (!ALLOWED_PERMISSIONS.has(name)) problems.push(`it asks for ${name}`);
  if (!badging.includes(`package: name='${PACKAGE}'`)) problems.push(`it is not ${PACKAGE}`);
  if (badging.includes('application-debuggable')) problems.push('it can be debugged');
  if (attribute('allowBackup') !== 'false') problems.push('it allows Google backup');
  if (!attribute('dataExtractionRules')) problems.push('it has no rules against moving its data to another phone');
  if (/CN=Android Debug/i.test(signature)) problems.push('it is signed with the debug key');
  const fingerprint = /SHA-256 digest: (\S+)/.exec(signature)?.[1] ?? 'unknown';
  return { problems, permissions, fingerprint };
}

async function main() {
  const tools = findTools();
  const key = await openKey(tools);
  const env = { ...key, ENSO_RELEASE: '1', NODE_ENV: 'production', JAVA_HOME: tools.jdk, ANDROID_HOME: tools.sdk };
  const version = /version: '([^']+)'/.exec(readFileSync(path.join(ROOT, 'app.config.ts'), 'utf8'))[1];

  // Always from scratch: android/ may hold the settings of a dev build.
  run(process.execPath, [path.join(ROOT, 'node_modules', 'expo', 'bin', 'cli'), 'prebuild', '--platform', 'android', '--clean', '--no-install'], { env });
  run(
    tools.java,
    [
      '-jar',
      path.join(ANDROID, 'gradle', 'wrapper', 'gradle-wrapper.jar'),
      'app:assembleRelease',
      '--no-daemon', // or Windows would keep files in android/ open
      `-PreactNativeArchitectures=${process.env.ENSO_ABIS || 'arm64-v8a'}`,
      '-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g',
    ],
    { env, cwd: ANDROID },
  );

  const built = path.join(ANDROID, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  const { problems, permissions, fingerprint } = inspect(built, tools);
  if (problems.length > 0) throw new Stop(`this build must not be installed:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);

  const apk = path.join('dist', `enso-${version}.apk`);
  mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  copyFileSync(built, path.join(ROOT, apk));
  try {
    // Left behind, the next dev build would carry the real app's name and data.
    rmSync(ANDROID, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  } catch {
    console.warn('\nandroid/ could not be removed. Delete it before the next dev build.');
  }

  console.log(`\nReady: ${apk}`);
  console.log(`Permissions: ${permissions.map((name) => name.split('.').at(-1)).join(', ')}. No internet.`);
  console.log(`Signed by: ${fingerprint}`);
  console.log(`\nInstall it, now or as an update:\n  adb install -r ${apk}`);
}

try {
  await main();
} catch (error) {
  if (!(error instanceof Stop)) throw error;
  console.error(`\n${error.message}`);
  process.exitCode = 1;
}
