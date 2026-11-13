# Dashed

A personal Windows dashboard with a clock, tasks, a notepad, a focus timer, an offline calendar, media controls, hardware usage and room for your photos.

## Development

Use Windows 11 x64, WebView2, the MSVC C++ Build Tools with a Windows SDK, stable Rust and Node.js 22.18 or later. From this folder, run

```powershell
npm.cmd ci
npm.cmd run tauri dev
```

Use **Edit layout** to move or resize widgets and add images. Choose **Done** to save the arrangement. Notepad saves your draft automatically. Use **Save As** to write a plain text file.

Use **Settings** to control **Launch at sign-in**. Opening Dashed again brings the first window to the front.

The desktop app stores its dashboard in `%LOCALAPPDATA%\app.dashed.dashboard\dashed.sqlite3`. For isolated testing, set `DASHED_DEV_DATA_DIR` to a separate folder before starting a debug build.

For the browser preview, run `npm.cmd run dev` and open [Dashed](http://127.0.0.1:1420). The preview uses its own browser storage and downloads text files.

```powershell
npm.cmd test
npm.cmd run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm.cmd run tauri build -- --debug --no-bundle
```

Build the Windows installer with `npm.cmd run build:release`.

## License

[Third-party notices](public/third-party-notices.txt)
