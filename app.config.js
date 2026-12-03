// app.json holds the app's config. This file changes it for the development build,
// which EAS's `development` profile and `npm start` select with APP_VARIANT=development.
//
// The development build is its own app, Notch Dev, so it installs beside Notch and
// keeps a database of its own. At launch it opens Metro at localhost:8081, which
// `npm start` connects to this computer, and shows its launcher if Metro isn't running.

const DEV_SERVER_URL = 'http://localhost:8081';

module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'development') {
    return config;
  }

  return {
    ...config,
    name: 'Notch Dev',
    scheme: `${config.scheme}-dev`,
    android: {
      ...config.android,
      package: `${config.android.package}.dev`,
    },
    plugins: [...config.plugins, ['expo-dev-client', { defaultLaunchURL: DEV_SERVER_URL }]],
  };
};
