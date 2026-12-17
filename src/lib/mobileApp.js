// Where "Get mobile app" downloads the Android app from. The file is the "android-app" release of the
// GitHub repo. To ship a new build, replace the file in that release (same name) and the link keeps working:
//   cd mobile && npx eas-cli@latest build -p android --profile preview
//   gh release upload android-app gym-manager.apk --clobber --repo My-Industry/gymapp
export const ANDROID_APK_URL = 'https://github.com/My-Industry/gymapp/releases/download/android-app/gym-manager.apk';
export const ANDROID_APK_SIZE = '100 MB'; // shown so people on mobile data know before they download

/**
 * True for a browser on an Android phone or tablet, where we have an app to offer. A best guess from the browser's
 * own description (it can be changed, e.g. "Request desktop site"), so use it to suggest, never to restrict.
 */
export function isAndroidBrowser(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent) {
  return /Android/i.test(String(userAgent));
}
