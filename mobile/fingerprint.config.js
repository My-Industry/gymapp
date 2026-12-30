// The "runtime version" that decides which installed apps may receive an over-the-air update (see app.json).
// It is worked out from the native side of the app. The version number is left out, so that changing
// "version" for a new release doesn't cut installed apps off from updates.
/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips: ['ExpoConfigVersions', 'PackageJsonAndroidAndIosScriptsIfNotContainRun'],
};
