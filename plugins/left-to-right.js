// Keeps the app laid out left to right on every phone. Notch is in English
// alone, and Expo's Android template would mirror its layout on a phone set to
// Arabic or Hebrew, with the arrows and chevrons still pointing the old way.
// It takes a new build to change, as it's written in the Android manifest.

const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

module.exports = config =>
  withAndroidManifest(config, mod => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:supportsRtl'] = 'false';
    return mod;
  });
