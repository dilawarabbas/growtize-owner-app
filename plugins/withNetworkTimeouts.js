// Expo config plugin: give React Native's HTTP client (OkHttp) timeouts and a connection ping.
//
// React Native builds its OkHttp client with no timeouts at all (connect, read and write are 0 = wait forever), and
// every call to Growtize shares one HTTP/2 connection. When that connection dies quietly (Wi-Fi change, NAT timeout),
// every request waits on it forever: screens spin and never load (seen on the Pixel, 2 Dec 2026). With a ping every
// 15 s a dead connection is closed and its calls fail as "No connection"; the next call opens a new connection.
const { withMainApplication } = require('expo/config-plugins');

const IMPORTS = [
  'import com.facebook.react.modules.network.OkHttpClientProvider',
  'import java.util.concurrent.TimeUnit',
];

const FACTORY = `    OkHttpClientProvider.setOkHttpClientFactory {
      OkHttpClientProvider.createClientBuilder(applicationContext)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .pingInterval(15, TimeUnit.SECONDS)
        .build()
    }
`;

module.exports = function withNetworkTimeouts(config) {
  return withMainApplication(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (cfg.modResults.language !== 'kt') throw new Error('withNetworkTimeouts: MainApplication is not Kotlin');
    if (src.includes('OkHttpClientProvider.setOkHttpClientFactory')) return cfg;
    for (const line of IMPORTS) {
      if (!src.includes(line)) src = src.replace(/^(package [^\n]+\n)/, `$1\n${line}\n`);
    }
    if (!src.includes('    loadReactNative(this)\n')) throw new Error('withNetworkTimeouts: loadReactNative(this) not found in MainApplication');
    src = src.replace('    loadReactNative(this)\n', `${FACTORY}    loadReactNative(this)\n`);
    cfg.modResults.contents = src;
    return cfg;
  });
};
