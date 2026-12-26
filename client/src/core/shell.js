// Oyunun kendi programıyla (SonVizit.exe) konuşma hattı. Tarayıcıda `shell` null'dır.
// Sayfa -> program: "hazir", "tamekran 0|1", "uyar 0|1", "dil en". Program -> sayfa: "tamekran 0|1".

const host = globalThis.chrome?.webview;

export const shell = host
  ? {
      tell: (message) => host.postMessage(message),
      listen: (handler) => host.addEventListener('message', (event) => handler(event.data)),
    }
  : null;
