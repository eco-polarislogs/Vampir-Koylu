// Windows'ta yerel derleme: React Native'in C++ nesne dosyalarının yolları 260 karakteri aşar.
// Uzun yol desteği yalnızca yeni CMake/ninja ile çalışır (ve Windows'ta LongPathsEnabled=1 ister).
// Yalnızca Windows'ta derlerken uygulanır; EAS (Linux) derlemelerine dokunmaz.
const { withAppBuildGradle } = require('expo/config-plugins');

const CMAKE_VERSION = '3.31.4';

module.exports = function withWindowsCmake(config) {
  if (process.platform !== 'win32') return config;
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(`version "${CMAKE_VERSION}"`)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /android\s*\{/,
        `android {\n    externalNativeBuild { cmake { version "${CMAKE_VERSION}" } }`,
      );
    }
    return cfg;
  });
};
