<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/wordmark-dark.svg">
    <img src="docs/images/wordmark.svg" width="175" alt="Dashed">
  </picture>
</h1>

<p align="center"><em>Keep your tasks, notes and focus timer together on your Windows desktop.</em></p>

<p align="center">
  <a href="../../releases/latest"><img src="https://img.shields.io/badge/Download-Windows_MSI-0078D4?style=flat-square&amp;logo=github&amp;logoColor=white" alt="Download the Windows installer"></a>
  <a href="#installation"><img src="https://img.shields.io/badge/Install-From_source-286B48?style=flat-square" alt="Build Dashed from source"></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/Contribute-Local_setup-386BED?style=flat-square" alt="Contributing to Dashed"></a>
</p>

<p align="center">
  <img src="docs/images/dashed-overview.png" width="1200" alt="Dashed showing a weekend bike ride checklist and notes alongside the clock, calendar and focus timer">
</p>

## About Dashed

Put your task list above the notepad, keep the calendar beside it and give the rest of the space to a photo. Dashed remembers the arrangement the next time you open it. Your tasks, notes and photos stay on your computer.

Planning a bike ride? Check the date, jot down the route and add a reminder to pick up your bike. Start a focus timer while you work through the list. You can pause music from **Now Playing** and check CPU, memory and GPU use in **System Stats**.

<br>

## Built with

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Preact](https://img.shields.io/badge/Preact-673AB8?style=for-the-badge&logo=preact&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-202020?style=for-the-badge&logo=rust&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

Tauri displays the Preact dashboard in WebView2. Rust handles files and Windows controls. Dashed creates its own SQLite database the first time you open it.

<br>

## Installation

Choose one method. For everyday use on Windows 11 x64, download the installer.

<details>
<summary><strong>Install on Windows</strong></summary>

1. Open the [latest release](../../releases/latest) and download the file ending in `_x64_en-US.msi`.
2. Run the installer. If WebView2 is missing, setup needs an internet connection to download it.
3. Open **Dashed** from the Start menu.

Dashed starts with Windows after the first launch. To turn this off, open **Settings** and switch off **Launch at sign-in**.

</details>

<details>
<summary><strong>Preview the dashboard in a browser</strong></summary>

Install Node.js 22.18 or later with npm. Download the project and open PowerShell in the folder containing `package.json`.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [Dashed](http://127.0.0.1:1420). The preview keeps its own data in your browser and downloads a copy when you save a file. Media controls, hardware readings and launch at sign-in require the Windows app.

Press **Ctrl + C** in PowerShell to stop the preview.

</details>

<details>
<summary><strong>Run locally for development</strong></summary>

On Windows 11 x64, install Node.js 22.18 or later with npm, stable Rust, WebView2 and the Visual Studio C++ Build Tools with a Windows SDK. Close Dashed and stop any running preview first.

Download the project and open PowerShell in the project root. To work with sample data, follow [Test with separate Windows data](CONTRIBUTING.md#test-with-separate-windows-data) before starting the app.

```powershell
npm.cmd ci
npm.cmd run tauri dev
```

The desktop window opens when the build finishes.

</details>

<details>
<summary><strong>Build the Windows installer from source</strong></summary>

Use Windows 11 x64 with Node.js 22.18 or later, npm, stable Rust, WebView2 and the Visual Studio C++ Build Tools with a Windows SDK. The first build downloads the packaging tools.

Download the project and open PowerShell in the project root.

```powershell
npm.cmd ci
npm.cmd run build:release
```

Open `src-tauri\target\release\bundle\msi` and run the installer. Start **Dashed** from the Start menu.

</details>

<br>

## Your first task

1. Type **Pick up the bike at 4** in **Add a task** and press **Enter**.
2. Write the route in **Notepad**. Dashed saves your draft as you type.
3. Choose **25 min** in **Focus Timer** and select **Start**.
4. Tick the task when you're done. Open **Completed** to find it again or uncheck it to put it back on the list.

Use **Search tasks** to find a task by part of its title, even after you complete it.

<br>

## Make the dashboard your own

<details>
<summary><strong>Arrange widgets and add a photo</strong></summary>

Select **Edit layout** at the top of the window. Drag a widget by its move handle or pull an edge or corner to resize it. You can also tab to a handle and use the arrow keys.

Choose **Add image** and pick a photo. Dashed keeps a copy in the dashboard. Resizing the frame crops the picture to fit. Choose **Done** to keep the changes or **Cancel** to go back.

</details>

<details>
<summary><strong>Work with a text file</strong></summary>

Choose **Open** in **Notepad** and select a plain text file. Typing updates your local draft. Press **Ctrl + S** to write it back to the file or **Ctrl + Shift + S** to save a separate copy.

If another program changes the file, choose **Save As** and give the draft a different name. You can then compare both copies.

</details>

<br>

## Configuration

Open **Settings** to change the appearance, restore the widget arrangement or choose when Dashed starts.

| Setting | Default | Purpose |
| --- | --- | --- |
| Appearance | Dark | Choose Light, Dark or System to follow Windows |
| Launch at sign-in | On for installed copies | Open Dashed when you sign in to Windows |
| Focus Timer | 25 minutes | Choose a session length in the timer widget |
| Desktop data | `%LOCALAPPDATA%\app.dashed.dashboard` | Stores the dashboard and its WebView2 profile |
| Browser preview | `127.0.0.1:1420` | Serves the development preview on this computer |

<br>

## Updates and backups

<details>
<summary><strong>Update Dashed</strong></summary>

Back up your dashboard and close Dashed. Download and run the MSI from the [latest release](../../releases/latest). If you build from source, download the updated project and repeat the steps for your [installation method](#installation).

Reopen Dashed and check a familiar task and your last note.

</details>

<details>
<summary><strong>What should I back up?</strong></summary>

Close Dashed before copying files. Paste `%LOCALAPPDATA%\app.dashed.dashboard` into the File Explorer address bar. Copy the entire folder to your backup location.

- **Dashboard** data lives in `dashed.sqlite3`, including tasks, the current draft, widget positions, photos and appearance.
- **Focus Timer** keeps its state in the WebView2 profile.
- **Text files** you open or save elsewhere need their own backups. Keep their original paths so the draft can find them again.

To restore a backup, close Dashed, move the current folder somewhere safe and copy the backup to the same location. Restore any separate text files before opening Dashed.

</details>

<br>

## Contributing

See [Contributing to Dashed](CONTRIBUTING.md) for the development setup, test commands and tips for reporting a bug.

## License

[MIT](LICENSE)
