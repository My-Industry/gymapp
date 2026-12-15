// Where "Get mobile app" downloads the Android app from. The file is the "android-app" release of the
// GitHub repo. To ship a new build, replace the file in that release (same name) and the link keeps working:
//   cd mobile && npx eas-cli@latest build -p android --profile preview
//   gh release upload android-app gym-manager.apk --clobber --repo My-Industry/gymapp
export const ANDROID_APK_URL = 'https://github.com/My-Industry/gymapp/releases/download/android-app/gym-manager.apk';
export const ANDROID_APK_SIZE = '95 MB'; // shown so people on mobile data know before they download
