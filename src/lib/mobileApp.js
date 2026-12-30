// Where "Get mobile app" downloads the Android app from. The file is the "android-app" release of the
// GitHub repo. Ship a new build with `npm run release:android`: it replaces the file (same name, so the link keeps
// working) and version.json, which installed apps read to offer the update.
export const ANDROID_APK_URL = 'https://github.com/My-Industry/gymapp/releases/download/android-app/gym-manager.apk';
export const ANDROID_VERSION_URL = ANDROID_APK_URL.replace(/[^/]+$/, 'version.json');
export const ANDROID_APK_SIZE = '50 MB'; // shown so people on mobile data know before they download

/** True when version.json describes a later build (Android versionCode) than the installed one. */
export function isNewerBuild(latest, installedBuild) {
  const next = Number(latest?.versionCode);
  const current = Number(installedBuild);
  return Number.isInteger(next) && Number.isInteger(current) && current > 0 && next > current;
}

/**
 * True for a browser on an Android phone or tablet, where we have an app to offer. A best guess from the browser's
 * own description (it can be changed, e.g. "Request desktop site"), so use it to suggest, never to restrict.
 */
export function isAndroidBrowser(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent) {
  return /Android/i.test(String(userAgent));
}
