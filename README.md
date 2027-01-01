# Plutonius

Plutonius is a local study planner and focus dashboard for Windows, built with Tauri 2 and Rust.

The browser version is available at https://yasukiii1.github.io/Plutonius/. Study data stays in the local storage of the browser where it is entered; it is not shared between devices or users.

## Features

- Plan, complete, edit, and remove study blocks.
- Use a focus and rest timer with subject and study-block tracking.
- Set a daily focus goal and review daily progress.
- Review subject totals and recent completed sessions.
- Browse the monthly study calendar and the last seven days of focus time.
- Choose full motion or follow the Windows reduced-motion setting.
- Store study data locally in WebView2.

## Build

Install Node.js, Rust, Microsoft C++ Build Tools, and the WebView2 Runtime. Then run:

```powershell
npm.cmd install
npm.cmd run tauri build
```

The Windows app loads its bundled interface from `desktop/`. The GitHub Pages
site uses `web/` independently. Desktop changes can be tested with
`npm.cmd test`, which covers subject edits, additions, and saved selections.

The Windows executable is produced at `src-tauri/target/release/plutonius.exe`. The NSIS installer is produced under `src-tauri/target/release/bundle/nsis/`.

## Data

The app keeps the existing Tauri identifier and local storage keys so existing Study Orbit data remains available after the Plutonius rename.
