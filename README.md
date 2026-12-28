# VerseFlow Studio

Scripture display for live services and streams. It listens to the speaker, recognises Bible references as they are spoken, and shows the verse in OBS after the operator approves it. Everything runs on one Mac, with no cloud service and no account.

![Typing a reference, choosing a background and sending the verse to the screen](docs/images/demo.gif)

![VerseFlow Studio with search, preview, on-screen view and style controls](docs/images/studio.png)

## What it does

- **Hears references.** Spoken forms such as "John chapter three verse sixteen", ranges and follow-up verses are turned into exact references.
- **Keeps the operator in charge.** In Assisted mode a heard verse waits for approval. Auto-live sends only when two separate speech recognisers agree on book, chapter and verse. It is off at every start.
- **Finds verses three ways.** Search by reference, by words, or by meaning in your own phrasing.
- **Shows full-screen or lower-third slides** with 14 built-in backgrounds, your own image, two typefaces and adjustable size and margin.
- **Feeds OBS directly.** The output is a transparent browser source at 1920 × 1080.
- **Includes four Bible texts:** KJV, BSB, WEB and the Open Luganda Contemporary Bible. Luganda can appear under the English verse.
- **Recovers cleanly.** One key clears the screen and cancels anything on its way. Another restores the last verse.

| Full screen | Lower third in OBS |
|---|---|
| ![Full-screen verse](docs/images/output-full.png) | ![Lower-third verse on a grey backdrop](docs/images/output-lower-third.png) |

## How it works

```mermaid
flowchart LR
  A[Audio input] --> B[Vosk in the browser<br/>WebAssembly]
  B --> C[Reference parser]
  C --> D[Decision desk]
  A -->|short clip| E[whisper.cpp<br/>local process]
  E -->|agrees or conflicts| D
  D -->|operator or Auto-live| F[Perl server on 127.0.0.1]
  F -->|long poll| G[OBS browser source]
```

### Engineering decisions

- **Recognition never publishes.** Speech produces candidates. One function in `web/desk.js` decides what may be sent. It has no timers or DOM access, so races are tested with a fake clock.
- **A cleared screen stays clear.** Each clear raises an epoch number, and the server refuses any slide prepared before it.
- **One studio controls the output.** A second tab can watch, but must take control before it can send.
- **No server dependencies.** The server uses only the Perl modules that ship with Perl. It listens on the loopback address and never writes audio to disk.
- **Meaning search runs in the browser.** Verses are stored as 384-value vectors in a prebuilt index, and a small ONNX model turns the query into a vector.

## Tech stack

React 19, Tailwind CSS 4, Base UI, Vite 8, Perl, Vosk (WebAssembly), whisper.cpp, ONNX Runtime Web.

## Run it

You need macOS and Google Chrome. The interface is already built, so Node.js is not needed to use it.

```bash
git clone https://github.com/johnseyi/verseflow-studio.git
cd verseflow-studio
perl server.pl --port 8733 --open
```

Add `http://127.0.0.1:8733/output?role=obs` to OBS as a browser source. The [operator guide](START-HERE.html) covers audio routing and use during a service.

### Optional models

Two models are too large for this repository. The script downloads them and checks their SHA-256 sums.

```bash
scripts/fetch-models.sh meaning     # 118 MB, search by meaning
scripts/fetch-models.sh verifier    # 148 MB, second recogniser
```

The second recogniser also needs a `whisper-server` program built from [whisper.cpp](https://github.com/ggml-org/whisper.cpp) v1.9.6 and placed in `runtime/`. Without it the app runs in Assisted mode, and Auto-live stays unavailable.

## Develop and test

```bash
npm ci
npx vite build                      # rebuild the interface from ui/
npx vite build -c vite.worker.js    # rebuild the meaning-search module
```

| Command | Covers |
|---|---|
| `node test.mjs` | 93,286 typed references across KJV, WEB and BSB |
| `node tests/desk.mjs` | Spoken references and publishing races |
| `node tests/server.mjs` | Server protocol |
| `node tests/ui.mjs 8771` | Studio and output in a private Chrome (needs both models and `whisper-server`) |
| `node tests/contrast.mjs 8781` | Text contrast on every background |
| `node tests/luganda.mjs` | Spoken Luganda references |

The browser tests use a temporary profile and refuse the ports used for real services. [SOURCES.txt](SOURCES.txt) lists the rest.

## Project layout

```
server.pl      local server: slide state, control, verification, service log
ui/            React studio source
web/           built studio, OBS output page, speech and matching modules, Bible data
tests/         protocol, race, contrast, language and browser tests
scripts/       model download
```

## Limits

- Tested on Apple silicon Macs with Chrome and OBS.
- Speech recognition makes mistakes. Assisted mode is the recommended setting for a live service.
- Listening for spoken Luganda is experimental and needs a separate model that is not provided here.

## Licence

VerseFlow code and artwork use the [MIT License](LICENSE.txt). Bible texts, models, fonts and photographs keep their own terms, listed in [SOURCES.txt](SOURCES.txt). The Luganda text is © Biblica, Inc. under CC BY-SA 4.0.
