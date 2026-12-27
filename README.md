# OpenChamber Dictionary

[![OpenChamber](https://img.shields.io/badge/OpenChamber-%E2%89%A5%202.12.0-2b2b2b?style=flat-square)](https://openchamber.dev)
[![Requires sdcv](https://img.shields.io/badge/requires-sdcv-orange?style=flat-square)](#requirements)
[![GitHub stars](https://img.shields.io/github/stars/kaanguru/openchamber-dictionary?style=flat-square)](https://github.com/kaanguru/openchamber-dictionary/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/kaanguru/openchamber-dictionary?style=flat-square)](https://github.com/kaanguru/openchamber-dictionary/commits/main)

Multi-language dictionary extension for [OpenChamber](https://openchamber.dev). Select text in a message, right-click, and choose **Dictionary** to look it up with the local `sdcv` CLI and your installed StarDict dictionaries.

The panel interface follows OpenChamber's language automatically (English and Turkish are included) and can be overridden in settings.

## Features

- Look up selected text from a message's context menu.
- Open the panel manually from the rail or chat **+** menu.
- Choose one installed dictionary or **All dictionaries**.
- Copy lookup results to the clipboard.
- Configure interface language, an extra StarDict directory, and a custom `sdcv` command.
- Remembers the selected dictionary and settings.

## Requirements

- OpenChamber `>= 2.12.0`
- `sdcv`:
  - Debian/Ubuntu: `sudo apt install sdcv`
  - macOS: `brew install sdcv`
  - Windows: put `sdcv.exe` on `PATH`, or set its full path in settings
- StarDict dictionary files (`.ifo`, `.idx`, `.dict`), for example under `~/.local/share/stardict/dic/`.

Every installed dictionary appears in the panel's **Language / dictionary** menu.

## Install

### Step-by-step

1. **Install `sdcv`.**
   - Debian/Ubuntu: `sudo apt install sdcv`
   - macOS: `brew install sdcv`
   - Windows: put `sdcv.exe` on `PATH`, or note its full path for the extension settings.
   - Other Linux: install `sdcv` with your distribution's package manager.
2. **Install at least one StarDict dictionary.** Place the dictionary files (`.ifo`, `.idx`, `.dict`) in a folder, for example:
   ```text
   ~/.local/share/stardict/dic/my-dictionary/
   ```
   `sdcv` also searches its own default directories.
3. **Verify the prerequisites.**
   ```bash
   sdcv -l
   sdcv -n -- hello
   ```
   `sdcv -l` should list your dictionary, and the lookup should print a definition.
4. **Add the extension to OpenChamber.** Open **Settings → Extensions**, then choose **Add** under **Folder, ZIP, or URL**:
   - **URL / Git:** `https://github.com/kaanguru/openchamber-dictionary`
   - **ZIP or folder:** use a downloaded repository ZIP or a cloned folder.
5. **Approve the local service permission.** Allow the extension's `sdcv` local service when OpenChamber asks. The service is required to run lookups.
6. **Open and configure the panel.** Open **Dictionary** from the rail or chat **+** menu, then open **Settings**:
   - Select the dictionary in **Language / dictionary**.
   - If your dictionary list is empty, set **Additional StarDict directory** to the folder containing the `.ifo`, `.idx`, and `.dict` files.
   - If `sdcv` is not on `PATH`, set **sdcv command** to its full path.
7. **Test a lookup.** Type a word and press **Search**, or select a word in a chat message and choose **Dictionary** from the context menu.

### Copy-paste setup prompt

If you use an AI agent with terminal access (such as OpenCode or an OpenChamber agent), you can paste this prompt to have it install and verify the prerequisites:

```text
Set up the prerequisites for the OpenChamber Dictionary extension on this machine. The extension uses the local `sdcv` CLI and StarDict dictionary files.

1. Check whether `sdcv` is installed and available on PATH. If not, install it using the system package manager (Debian/Ubuntu: `sdcv` via apt; macOS: `sdcv` via Homebrew). If this platform cannot run `sdcv` natively, stop and tell me the best option.
2. Search for existing StarDict dictionary files (`*.ifo` with matching `*.idx` and `*.dict`) under `~/.local/share/stardict/dic` and other standard `sdcv` locations.
3. If no dictionary exists, ask me which language pair and dictionary I want before downloading anything. Do not overwrite existing dictionaries. If I provide files, place them under `~/.local/share/stardict/dic/<dictionary-name>/`.
4. Verify with `sdcv -l` and `sdcv -n -- hello`. If `sdcv` is in a non-standard location or the dictionaries use a custom directory, tell me the exact values to enter in the extension's Settings.
5. Report what you installed or changed, the `sdcv` command/path, and the dictionary directory. Do not modify OpenChamber configuration files.
```

### Manual ZIP or folder install

For a manual ZIP install, include at least:

- `package.json`
- `panel/index.html`
- `panel/main.js`
- `panel/styles.css`
- `service/main.js`

## Usage

- Select a word in a message → right-click → **Dictionary**. The dialog opens and looks it up.
- Or open the Dictionary panel from the chat **+** menu or the OpenChamber rail.
- Type a word in the panel and press **Search**.
- Pick one dictionary or **All dictionaries** from **Language / dictionary**; changing it selects the dictionary for the current lookup and re-runs it.
- Use **Copy** to copy the senses as text.

### Settings

Open the panel and choose **Settings** in the header:

- **Interface language**: Auto (follow OpenChamber), English, or Türkçe.
- **Additional StarDict directory**: optional extra directory passed to `sdcv` in addition to its default directories. `~` is expanded.
- **sdcv command**: command name or full path when `sdcv` is not on `PATH`. Leave empty to use `sdcv`.

Settings are stored in OpenChamber extension storage (device-scoped when supported) and applied to subsequent requests.

## How it works

The extension has two parts:

```text
OpenChamber dialog / panel (sandboxed iframe)
        │  host.serviceRequest
        ▼
Local dictionary service (127.0.0.1, bearer token)
        │  child_process.execFile
        ▼
sdcv + StarDict dictionaries
```

- **Panel** (`panel/main.ts`) renders the UI and talks to OpenChamber through `@openchamber/sdk`. It does not access the filesystem or run processes directly.
- **Service** (`service/main.ts`) is a loopback HTTP server started by OpenChamber on the first `serviceRequest` after approval. It receives `OPENCHAMBER_SERVICE_PORT` and `OPENCHAMBER_SERVICE_TOKEN` from the host and authenticates every request with the bearer token.
- Settings are sent from the panel to the service as query parameters, so the service stays stateless between requests except for a short dictionary-list cache.

Service endpoints:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Readiness check used by OpenChamber |
| `GET` | `/dictionaries` | Lists dictionaries from `sdcv -l` |
| `GET` | `/lookup` | Looks up `word`, optionally restricted by `dict` |

Query parameters used by the panel include `word`, `dict`, `dir`, and `sdcv`.

The service runs with the user's permissions and `service.permissions.exec: ["sdcv"]` documents that it only invokes `sdcv`; it is not an OS sandbox.

## Project layout

```text
panel/
  main.ts       panel UI source
  main.js       compiled panel bundle
  index.html    iframe document
  styles.css    theme-token-driven styles

service/
  main.ts       local service source
  main.js       compiled service bundle

package.json    OpenChamber manifest, scripts, dependencies
README.md
```

## Development

```bash
bun install
bun run build
bunx openchamber-guest-check .
```

Individual build commands:

```bash
bun run build:panel
bun run build:service
```

After editing TypeScript sources, run `bun run build` and reload the extension in OpenChamber. OpenChamber does not compile extensions on install: `panel/main.js` and `service/main.js` are compiled artifacts and must be kept up to date and committed. `bunx openchamber-guest-check .` verifies that the package manifest and required build files would pass installation.

There is no automated test suite or linter configured; verify changes with the build, the guest check, and a manual lookup and settings test in OpenChamber.

### Making changes

- UI strings: add entries to both languages in `STRINGS` in `panel/main.ts` and update `refreshUi()` for static labels.
- Lookup parsing: see `stripMarkup()`, `readDictionaryEntry()`, and `splitSenses()` in `service/main.ts`.
- Service configuration: see `optionsFromQuery()` and `sdcvInvocation()` in `service/main.ts`.
- Panel/service contracts: request and response types are defined separately in `panel/main.ts` and `service/main.ts`. There is no shared types module, so update both sides together.
- Styling: use the `--oc-*` CSS variables in `panel/styles.css`; OpenChamber applies them through `applyHostReady`.

## Troubleshooting

- **`sdcv was not found`**: install `sdcv`, make sure it is on `PATH`, or set the full path in Settings.
- **Dictionary list is empty**: verify StarDict `.ifo`, `.idx`, and `.dict` files are installed or set an additional StarDict directory.
- **`Could not reach the local dictionary service`**: confirm the extension's local service permission is approved and reload/restart OpenChamber.
- **Changes do not appear after editing**: run `bun run build` again and reload the extension.
- **Lookup returns similar words**: `sdcv` may use fuzzy matching when an exact word is not found.

## Notes

- Dictionary data is intentionally not bundled because of licensing and size; users supply their own StarDict files.
- `panel/main.js` and `service/main.js` are committed compiled artifacts; do not edit them by hand.
