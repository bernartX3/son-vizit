# Son Vizit

[Türkçe](README.md)

A co-op horror game for 1 to 4 players that runs in the browser. You are on night duty at the Karaçam Hospital for Nervous Diseases. The Head Doctor has been dead for years, but he still makes his rounds. No game engine: vanilla JS, Three.js, Socket.io, Howler and Web Audio.

The game itself is available in 15 languages. Code comments and internal docs are in Turkish.

![Main menu with the hospital at night](docs/ekran/menu.jpg)

<table>
<tr><td width="50%"><img src="docs/ekran/hastane.jpg" alt="The hospital entrance, a figure in an upper window"></td><td width="50%"><img src="docs/ekran/yol.jpg" alt="Driving through the forest at night"></td></tr>
<tr><td><img src="docs/ekran/vizit.jpg" alt="The Head Doctor pushing his cart at the end of a corridor"></td><td><img src="docs/ekran/bashekim.jpg" alt="The Head Doctor approaching with a saw"></td></tr>
</table>

![The lecture theatre with an operating table and a skeleton](docs/ekran/anfi.jpg)

## Play

Ready-made program for Windows 10 and 11: [SonVizit.exe](https://github.com/bernartX3/son-vizit/releases/latest). Download it and double-click. Everyone in a room needs the same version. The program is not signed; if Windows warns you, choose **More info**, **Run anyway**.

## Run from source

Requires Node 22.12 or newer.

```powershell
npm install
npm run dev
```

Open `http://localhost:5180`. Wear headphones.

Production build on your own machine, served at port 3100:

```powershell
npm run build
npm start
```

Tests:

```powershell
npm test
```

## What you need to add

These are left out of the repository on purpose. `npm run dev` works without any of them.

| What | Where | Why |
| --- | --- | --- |
| Discord Application ID | `tools/exe/discord.txt` (see `discord.example.txt`) | Shows the game on your Discord profile. Without the file the feature is off. Create an application at [discord.com/developers](https://discord.com/developers/applications) and upload the images in `tools/exe/discord/` as Rich Presence art assets under the same names |
| `cloudflared.exe` | `tools/exe/indirilen/` | Only for `npm run exe`. Get `cloudflared-windows-amd64.exe` from the [cloudflared releases](https://github.com/cloudflare/cloudflared/releases) and rename it |
| Rust toolchain `stable-x86_64-pc-windows-gnu` and MinGW-w64 | Installed on your computer | Only for `npm run exe` |
| `VITE_SERVER_URL`, `CLIENT_ORIGIN` | Environment variables of your host (see `.env.example`) | Only if the client and the server are hosted separately |

Never commit these or your `.env` files. `.gitignore` already keeps them out.

## Playing with friends

**Windows program.** `npm run exe` builds `paylas/SonVizit.exe`, a single file that installs and opens the game in its own window. Whoever creates a room hosts the server on their own computer through a free Cloudflare tunnel; friends join with a four-letter code. The code is looked up through [ntfy.sh](https://ntfy.sh), which only ever sees the encrypted server address. The program is not signed, so Windows may warn about it. Everyone needs the same version.

**Web hosting.** Connect the repository to Render (`render.yaml`) or Railway (`railway.json`). One service serves both the game and the rooms. Rooms live in memory, so run a single instance.

## Adding a language

Copy `shared/i18n/sozluk/en.js`, translate the values, then register the language in `shared/i18n/translate.js` and `shared/i18n/words.js`. The keys are the game's Turkish sentences. `npm test` lists anything missing.

## Credits

Sounds by Joseph Sardin, [BigSoundBank](https://bigsoundbank.com), CC0. The recordings used are listed in `tools/ses/KAYNAKLAR.md`.
