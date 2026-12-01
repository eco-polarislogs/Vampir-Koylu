// Windows'ta yerel derleme: React Native'in C++ nesne dosyalarının yolları 260 karakteri aşar.
// SDK'daki ninja (1.10) uzun yolları desteklemez. Android hedefinde CMake'in nesne yolu sınırı
// tanımlı olmadığından adlar kısaltılmaz; CMAKE_OBJECT_PATH_MAX verince CMake uzun nesne
// adlarını özetle (hash) kısaltır. Yalnızca Windows'ta derlerken uygulanır; EAS'e dokunmaz.
const { withAppBuildGradle } = require('expo/config-plugins');

const CMAKE_VERSION = '3.31.4';
const OBJECT_PATH_MAX = 200;

module.exports = function withWindowsCmake(config) {
  if (process.platform !== 'win32') return config;
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(`version "${CMAKE_VERSION}"`)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /android\s*\{/,
        `android {\n    externalNativeBuild { cmake { version "${CMAKE_VERSION}" } }`,
      );
    }
    if (!cfg.modResults.contents.includes('CMAKE_OBJECT_PATH_MAX')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /defaultConfig\s*\{/,
        `defaultConfig {
        externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=${OBJECT_PATH_MAX}" } }`,
      );
    }
    return cfg;
  });
};
