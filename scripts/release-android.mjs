// Builds the Android APK in Expo's cloud and puts it in the "android-app" GitHub release, with the version.json
// that installed apps read to offer the update.
//   npm run release:android                 build, then upload
//   npm run release:android -- --latest     upload the newest finished build without building again
// Needs: npx eas-cli login, and gh auth login.

import { execSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ANDROID_APK_URL } from '../src/lib/mobileApp.js';
import { VERSION } from '../src/lib/version.js';

const REPO = 'My-Industry/gymapp';
const TAG = 'android-app';
const eas = (args) => JSON.parse(execSync(`npx --yes eas-cli@latest ${args} --json --non-interactive`,
  { cwd: 'mobile', encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 20 * 1024 * 1024 }));

const build = process.argv.includes('--latest')
  ? eas('build:list --platform android --buildProfile preview --status finished --limit 1')[0]
  : eas('build --platform android --profile preview --wait')[0];

const source = build?.artifacts?.applicationArchiveUrl;
if (build?.status !== 'FINISHED' || !source) throw new Error(`The build did not finish (${build?.status}).`);
if (build.appVersion !== VERSION) throw new Error(`The build is ${build.appVersion} but src/lib/version.js says ${VERSION}.`);

const dir = mkdtempSync(path.join(tmpdir(), 'gym-apk-'));
const apk = path.join(dir, 'gym-manager.apk');
const info = path.join(dir, 'version.json');
const download = await fetch(source);
if (!download.ok) throw new Error(`Couldn't download the APK (${download.status}).`);
writeFileSync(apk, Buffer.from(await download.arrayBuffer()));
writeFileSync(info, JSON.stringify({ version: build.appVersion, versionCode: Number(build.appBuildVersion), url: ANDROID_APK_URL }));

// The APK goes first: version.json must never point at a file that isn't there yet.
const gh = (args) => execSync(`gh release ${args} --repo ${REPO}`, { stdio: 'inherit' });
gh(`upload ${TAG} "${apk}" --clobber`);
gh(`upload ${TAG} "${info}" --clobber`);
gh(`edit ${TAG} --notes "Android app for Gym Manager (version ${build.appVersion}). Download gym-manager.apk on an Android phone and open it to install. Sign in with your Gym Manager username and password."`);
console.log(`Released ${build.appVersion} (build ${build.appBuildVersion}).`);
