<h1 align="center">
  <img src="docs/images/wordmark-dark.svg" width="175" alt="Dashed">
</h1>

<p align="center"><em>A personal Windows dashboard for your day.</em></p>

<p align="center">
  <a href="../../releases/latest"><img src="https://img.shields.io/badge/Download-Windows_MSI-0078D4?style=flat-square&amp;logo=github&amp;logoColor=white" alt="Download the Windows installer"></a>
  <a href="https://github.com/luciuzed/dashed-mobile"><img src="https://img.shields.io/badge/Mobile-Android%20%26%20iOS-0078D4?style=flat-square&amp;logo=github&amp;logoColor=white" alt="Mobile (Android &amp; iOS)"></a>
  <a href="#development-and-debug-builds"><img src="https://img.shields.io/badge/Build-From_source-386BED?style=flat-square" alt="Build Dashed from source"></a>
</p>

<p align="center"><img src="docs/images/image.png" width="1200" alt="Illustration of the Dashed desktop dashboard in dark mode"></p>

## About Dashed

Dashed brings a clock, tasks, a notepad, a focus timer, a calendar, Now Playing controls, and hardware stats into one Windows 11 dashboard. Choose Light, Dark, or System appearance, resize and arrange the widgets, and add photos to make the dashboard your own.

Tasks, the active notepad draft, images, layout, and appearance stay on your device. The offline calendar highlights today's date and lets you browse past and future months.

## Install on Windows

Download the latest `Dashed_…_x64_en-US.msi` from [GitHub Releases](../../releases/latest), run it, and open **Dashed** from the Start menu. Dashed uses Windows 11 x64 and WebView2. Change **Settings → Launch at sign-in** to control whether it opens when you sign in.

<details open>
<summary><strong>Arrange widgets and add images</strong></summary>

1. Select **Edit layout** beside the appearance control. Drag a move handle to reposition a widget, or pull a border or corner to resize it. You can also focus a handle and use the arrow keys.
2. Select **Add image** and pick a file. Dashed fits its original proportions into a widget-sized space, regardless of the file's pixel dimensions. Resizing the frame crops the image to fill it. You can move the image or remove it while editing.
3. Select **Done** to save the arrangement and image copies on your device, or **Cancel** to discard the edits.

</details>

<details>
<summary><strong>Save notes to a file</strong></summary>

The Notepad keeps a local working draft as you type. Use **Open** to read a plain-text file, or **Save** or **Save as** to write your draft to a file.

</details>

## Built With

### Frontend

Dashed's Preact interface is bundled with the desktop app and displayed in Windows WebView2.

![Preact](https://img.shields.io/badge/Preact-673AB8?style=for-the-badge&logo=preact&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)

### Desktop

![Rust](https://img.shields.io/badge/Rust-202020?style=for-the-badge&logo=rust&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

## Development and debug builds

<details>
<summary><strong>Run locally and test</strong></summary>

On Windows, install Git, Node.js 22.18 or later, stable Rust, the MSVC C++ Build Tools with a Windows SDK, and WebView2. [Tauri's Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows)

Clone the repository and run the commands below. If you are working from a fork, use your fork's clone URL.

```powershell
git clone https://github.com/luciuzed/dashed.git
cd dashed
npm.cmd ci
npm.cmd run tauri dev
```

For the browser preview, run `npm.cmd run dev` and open `http://127.0.0.1:1420`. The preview uses separate browser storage. Windows integrations run in the desktop app.

Run the frontend and Rust checks from the repository root.

```powershell
npm.cmd test
npm.cmd run build
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

</details>

<details>
<summary><strong>Build a Windows debug executable</strong></summary>

For local testing with the frontend bundled into the app, run this from the repository root after `npm.cmd ci`.

```powershell
npm.cmd run tauri build -- --debug --no-bundle
```

Run `src-tauri/target/debug/dashed.exe` directly. If you set `CARGO_TARGET_DIR`, look in its `debug` folder.

</details>

Dashed bundles Geist, JetBrains Mono, and Lucide icons under their respective licenses. [Third-party notices](./public/third-party-notices.txt)
