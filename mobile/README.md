# Gym Manager — phone app (Android and iOS)

Expo (SDK 58) app that uses the same server, accounts and Google Sheets as the website.

## Run it on your phone
1. Install **Expo Go** from the Play Store or App Store.
2. Tell the app where the server is, one of:
   - **Your live website:** copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL=https://your-site`.
   - **This computer:** leave it unset, and in the folder above run `npm run dev:phone`
     (only on a network you trust; allow it if Windows Firewall asks).
3. In this folder:
   ```bash
   npm install
   npx expo start
   ```
4. Scan the QR code: on Android from inside Expo Go, on iPhone with the Camera app.
   The phone and computer must be on the same Wi-Fi.

After changing `.env`, restart with `npx expo start -c`.

## Install it on an Android phone
This builds an APK in Expo's cloud (free account needed). It talks to the server named in `eas.json`.
```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```
Open the link it prints on the phone, download the APK and allow installing from that source.
The app then works without your computer, on any internet connection.

## Layout
```
src/app/          one file per screen (Expo Router)
src/components/   forms and UI pieces
src/state/        sign-in and member data
src/lib/api.js    calls to /api
../src/lib/       business rules shared with the website (imported as @lib/...)
```
A change in `../src/lib` affects both the website and this app.

## Super admins
They sign in on the same screen as everyone else. The app then shows the website's own console
(`/superadmin`) inside it (`src/components/OwnerConsole.jsx`), so the two are always the same.

## Not in the phone app
Choosing a super admin's first password (the emailed link) and the Google/OneDrive backup sign-in are website only.
The password-reset link in the email opens the website.

## Publishing to the stores
Expo Go is for development. For the Play Store and App Store, build with
[EAS](https://docs.expo.dev/eas/index.md). That needs your own app identifiers, icons, a Google Play
account and an Apple Developer account, and `EXPO_PUBLIC_API_URL` set to the live `https` site.
