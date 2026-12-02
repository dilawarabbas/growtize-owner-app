// Expo config plugin: sign release builds with the Play upload key, never with the debug key.
//
// Expo's generated android/app/build.gradle signs release builds with the public debug keystore. An AAB uploaded like
// that would make the debug key the app's upload key. This plugin points release builds at the upload key named by
// four Gradle properties, kept outside the repo (~/.gradle/gradle.properties), and stops any release build without
// them:
//   GROWTIZE_UPLOAD_STORE_FILE      absolute path of the upload keystore (.jks)
//   GROWTIZE_UPLOAD_STORE_PASSWORD  the keystore's password
//   GROWTIZE_UPLOAD_KEY_ALIAS       the key's alias (e.g. upload)
//   GROWTIZE_UPLOAD_KEY_PASSWORD    the key's password
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING = `
        release {
            if (findProperty('GROWTIZE_UPLOAD_STORE_FILE')) {
                storeFile file(findProperty('GROWTIZE_UPLOAD_STORE_FILE'))
                storePassword findProperty('GROWTIZE_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('GROWTIZE_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('GROWTIZE_UPLOAD_KEY_PASSWORD')
            }
        }`;

const GUARD = `
// Growtize Pulse: a release build needs the upload key (plugins/withReleaseSigning.js), never the debug key.
gradle.taskGraph.whenReady { graph ->
    if (graph.allTasks.any { it.name.toLowerCase().contains('release') } && !findProperty('GROWTIZE_UPLOAD_STORE_FILE')) {
        throw new GradleException('No upload key: set GROWTIZE_UPLOAD_STORE_FILE, GROWTIZE_UPLOAD_STORE_PASSWORD, GROWTIZE_UPLOAD_KEY_ALIAS and GROWTIZE_UPLOAD_KEY_PASSWORD in ~/.gradle/gradle.properties (see plugins/withReleaseSigning.js).')
    }
}
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes('GROWTIZE_UPLOAD_STORE_FILE')) return cfg;

    const debugBlock = /(signingConfigs \{\s*debug \{[^}]*\})/;
    if (!debugBlock.test(src)) throw new Error('withReleaseSigning: signingConfigs.debug not found in app/build.gradle');
    src = src.replace(debugBlock, `$1${RELEASE_SIGNING}`);

    const releaseUsesDebug = /(release \{\s*(?:\/\/[^\n]*\n\s*)*)signingConfig signingConfigs\.debug/;
    if (!releaseUsesDebug.test(src)) throw new Error('withReleaseSigning: release buildType signing line not found in app/build.gradle');
    src = src.replace(releaseUsesDebug, '$1signingConfig signingConfigs.release');

    cfg.modResults.contents = src + GUARD;
    return cfg;
  });
};
