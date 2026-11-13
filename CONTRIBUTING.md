# Contributing to Dashed

## Run the dashboard

Use Node.js 22.18 or later and npm. Open PowerShell in the project root and install the locked dependencies.

```powershell
npm.cmd ci
```

For changes to a widget, start the browser preview.

```powershell
npm.cmd run dev
```

Open [Dashed](http://127.0.0.1:1420) in a separate browser profile. The preview keeps tasks, drafts, photos and settings in that profile. Stop the server with **Ctrl + C** before starting the desktop app.

## Test with separate Windows data

Use Windows 11 x64, WebView2, stable Rust and the Visual Studio C++ Build Tools with a Windows SDK. Close any running copy of Dashed first. A second launch brings the existing window to the front.

Choose an empty folder for testing. In the same PowerShell window, set the database and WebView2 paths. Replace the sample paths if you want to keep the files elsewhere.

```powershell
$env:DASHED_DEV_DATA_DIR = "$env:TEMP\Dashed-test\data"
$env:WEBVIEW2_USER_DATA_FOLDER = "$env:TEMP\Dashed-test\webview"
```

Start the desktop app.

```powershell
npm.cmd run tauri dev
```

Only debug builds use `DASHED_DEV_DATA_DIR`. Without it, the app opens the usual database in `%LOCALAPPDATA%\app.dashed.dashboard`. The WebView2 profile holds the focus timer. Use copies of text files when testing **Save**. The **Launch at sign-in** switch changes your Windows account even with a separate database.

## Find the code

- [src/main.tsx](src/main.tsx) loads the dashboard. [src/board.tsx](src/board.tsx) places each widget.
- [src/layout.ts](src/layout.ts) calculates positions. [src/use-layout-editor.ts](src/use-layout-editor.ts) handles dragging, resizing and keyboard input.
- [src/backend.ts](src/backend.ts) connects the widgets to Windows or the [browser preview](src/preview.ts).
- [src-tauri/src](src-tauri/src) contains the Tauri commands, SQLite store, document handling, system readings and media controls.
- [tests](tests) covers the JavaScript and TypeScript logic. Rust tests live alongside the code they exercise.

## Check a change

Run the frontend tests and build the preview.

```powershell
npm.cmd test
npm.cmd run build
```

For desktop changes, run the Rust checks and build a debug executable.

```powershell
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
npm.cmd run tauri build -- --debug --no-bundle
```

Check the affected widgets at a narrow and a wide window size in both themes. Try the keyboard as well as the mouse. For storage changes, add a task, a note and a picture, restart the app and check each one. For file changes, edit the same file outside Dashed and confirm that **Save** leaves the newer copy intact.

To check packaging, run `npm.cmd run build:release`. Test the MSI in a separate Windows account or virtual machine. The installed app enables launch at sign-in on first use.

## Report a bug or open a pull request

Include the Windows version, how you started Dashed, the steps to reproduce the problem and what you expected. Use sample data in screenshots. Leave out databases, personal files and media details.

Keep a pull request focused on one change. Explain what users will notice, list the checks you ran and add a regression test when you can. Include before and after screenshots for visual changes.
