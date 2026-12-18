<p align="center">
  <img src="docs/assets/lotse-icon.png" width="96" height="96" alt="Lotse app icon">
</p>

<h1 align="center">Lotse</h1>

<p align="center">
  <strong>Let agents build. You steer.</strong><br>
  Run tasks in parallel, keep their context together, and review every change.<br>
  A desktop workspace for developers who build with AI agents.
</p>

<p align="center">
  <a href="https://github.com/appbackstube/lotse/releases/latest">Download for macOS</a> ·
  <a href="https://appbackstube.github.io/lotse/">Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#building-from-source">Build from source</a>
</p>

![Lotse taskboard with tasks organized into Inbox, In progress, In review, and Done](docs/assets/taskboard.png)

Lotse brings your tasks, agent conversations, Git changes, sketches, and previews into one place. Open an existing repository, connect your model provider, and give each task an agent. Work in your current checkout or give tasks separate Git worktrees, then review the results beside the conversation that produced them.

## Why Lotse

Parallel agents create more work to keep track of. Lotse keeps that work visible and gives each task a place to continue.

| When… | Lotse helps you… |
| --- | --- |
| Several agents need to change the same project. | Give tasks separate branches and Git worktrees so their edits stay apart. |
| Context is scattered across chats, files, and browser tabs. | Keep the brief, conversation, attachments, drawing, browser, and preview with the task. |
| An agent finishes and hands you a diff. | Compare changes against your chosen base branch and ask for revisions beside the code. |
| An agent needs a decision or approval. | Find pending questions and approvals in the attention stack, even while viewing another task. |
| You repeat the same instructions. | Reuse saved agent roles and playbooks, or schedule prompts. |

## Quick start

You need a Mac, a local Git repository, and an API key for OpenRouter or another OpenAI-compatible model provider. Model usage is billed by your provider.

1. **Install Lotse.** Download the DMG for your Mac, open it, and drag Lotse to Applications.

   | Apple Silicon (M-series) | Intel |
   | --- | --- |
   | [Download for Apple Silicon](https://github.com/appbackstube/lotse/releases/latest/download/Lotse_Apple_Silicon.dmg) | [Download for Intel](https://github.com/appbackstube/lotse/releases/latest/download/Lotse_Intel.dmg) |

   Builds are ad-hoc signed and **not notarized by Apple**. macOS may require approval in **System Settings → Privacy & Security** before opening Lotse.

2. **Connect your model provider.** Add your API key during setup. OpenRouter is prefilled; you can configure another OpenAI-compatible provider.
3. **Open your repository and create a task.** Describe the result you want. Choose the current workspace or a separate worktree for isolated changes.
4. **Start the agent and review its work.** Follow the conversation, answer questions, and inspect the Changes tab before deciding what to keep.

## A workspace for the whole task

### Plan and delegate

Organize work in List, Kanban, or Gantt. Keep descriptions, attachments, dates, and conversations with each task. Save agent roles for recurring responsibilities and playbooks for reusable prompts. Ask a task agent or the Workspace chat to split work, start other task agents, and collect their results.

Scheduled prompts run once, at a fixed interval, or on selected weekdays at local times in a chosen time zone while the repository is open.

Enable **Work until complete** from the **+** menu in a task or Workspace chat to let Jev check the agent’s result. **Enable Jev by default** in **Settings → Providers and Credentials** applies to new tasks and Workspace chats without their own setting. Jev shares excerpts of the request, agent report, and task description (if applicable) with OpenRouter and Jev using the same key as Voice. If Jev confidently finds work remaining, the agent resumes the same conversation automatically without bypassing approvals. The chat records Jev’s choice, confidence, and the threshold used; the board status stays unchanged. The threshold defaults to 80% and can be changed in **Settings → Providers and Credentials**. The loop stops on confirmation, a blocker, uncertainty, manual stop, or after three automatic continuations. Plan mode and Telegram-originated Workspace messages do not run Jev.

Enable the optional Feed in **Settings → General** to read status updates posted by task agents with `post_feed_entry`. Entries are stored locally per repository; you can open the originating task or delete an entry. Disabling the Feed keeps existing entries.

### Review the result

Use **Archive task** on an individual task or **Archive all tasks** in a board column menu. Archiving removes clean local task worktrees, including ignored files inside them, without deleting their branches. Tasks with unsaved Git changes or running agents are skipped. The **Archive** in the Tasks toolbar keeps task history and attachments available to read, but does not restore tasks to the board.

Read the diff alongside the agent's explanation. Task changes compare against the merge base with your chosen base branch and include uncommitted work. Use the Workspace view for repository review and follow-up changes.

![Lotse Workspace showing code changes beside the agent conversation](docs/assets/workspace.png)

### Keep ideas and previews close

Sketch in **Draw**, ask the agent for an interactive HTML prototype in **Sandbox**, or open a website or local development server in the task's **Browser**. These views stay attached to the task so you can return to the work with its context.

<table>
  <tr>
    <td width="50%"><img src="docs/assets/task-draw.png" alt="Task drawing canvas beside the agent conversation"></td>
    <td width="50%"><img src="docs/assets/task-sandbox.png" alt="Interactive task prototype in the Sandbox tab"></td>
  </tr>
  <tr>
    <td align="center">Sketch the idea.</td>
    <td align="center">Try the result.</td>
  </tr>
</table>

### Connect your tools

Add local or remote MCP servers to give agents access to the tools and documentation you use. Connect GitHub Inbox to import issues and pull requests as linked tasks. Imported tasks remain local: later edits do not sync in either direction.

Under **Settings → Approvals & Access**, configure when Codex can request approval, who reviews requests, and which file paths and network access sandboxed commands receive. Set a default and tool exceptions for Lotse’s built-in MCP server and each configured external MCP server. Use **Load tools** to discover tools on enabled external servers. Save while Codex is idle. New and resumed chats, agents, and pipeline steps use the same settings on their next turn. Older per-chat and per-agent approval choices are ignored rather than migrated to broader access.

Repository memory keeps reusable project knowledge available for future conversations. Saved roles and playbooks are shared across repositories in the app.

### Record and transcribe locally

Open **Meeting Notes** in the toolbar to record. Choose a transcription language and summary model in **Settings → Meeting Notes**. On Apple Silicon with macOS 26 or later, Lotse uses Apple Speech to transcribe the microphone and system audio separately as you record. The selected speech model may need a one-time download. When a summary model is selected, Lotse sends only the transcript to the active provider to generate a title and summary. Without a model, recordings and transcripts stay local and meetings display a date-based title.

Use **⌘K** to search the current repository's tasks, comments, chats, and memory. Search runs locally and supports partial words and small typing errors; filters narrow the results by type.

## Before you start

**Do I need to move my code?** No. Lotse opens existing local Git repositories. Use separate worktrees when running agents that should edit independently; agents sharing a checkout can make overlapping changes.

**Is a ChatGPT subscription enough?** Lotse uses your model-provider API key. ChatGPT subscription sign-in is not available, and provider usage is billed separately.

**Where does my data go?** Tasks and conversations are stored locally. Prompts and context sent to a model provider or connected tool follow that service's terms. Provider keys, GitHub tokens, and MCP secrets use local, unencrypted credential files; saved website logins use macOS Keychain. See the [credential storage details](docs/REFERENCE.md#oauth-mcp-servers) and [task browser reference](docs/REFERENCE.md#task-browser-macos-11).

## Building from source

Use macOS with Git, Node.js 22, Rust through [rustup](https://rustup.rs/), and the [Tauri macOS prerequisites](https://v2.tauri.app/start/prerequisites/#macos). The repository pins its Rust toolchain in [`rust-toolchain.toml`](rust-toolchain.toml).
Apple Silicon builds require Xcode 26 or newer for the local transcription backend.

Install the `wasm32-unknown-unknown` Rust target with `rustup target add wasm32-unknown-unknown`; development and production builds compile the local audio filter to WebAssembly.

```sh
git clone https://github.com/appbackstube/lotse.git
cd lotse
npm ci
sh scripts/prepare-app-server.sh
npm run tauri dev
```

The preparation script downloads verified agent runtimes and compiles Lotse's OAuth patch for Apple Silicon and Intel. This first build can take a while. To prepare only your Mac's architecture, pass `aarch64-apple-darwin` or `x86_64-apple-darwin` to the script.

For a frontend-only preview, use `npm run dev`; native app features require `npm run tauri dev`. Create macOS installers with `npm run build:mac`, or use `npm run build:mac:arm64` / `npm run build:mac:intel` for one architecture. See [packaging and releases](docs/REFERENCE.md#small-macos-dmgs).

Run the core checks from the repository root:

```sh
npm run lint
npm run typecheck
npm test
npm run check:rust
cargo test --manifest-path src-tauri/Cargo.toml --lib
npm run build
```

ESLint checks React hooks; `npm run lint:fix` applies available lint fixes. Prettier formats TypeScript, TSX, and CSS in `src`: use `npm run format` to write changes or `npm run format:check` to report differences. To format only files you touched, pass their paths directly to `npx prettier --write`. Format checking is separate from the build while existing files are migrated gradually.

Run `npm run doctor` for an advisory React Doctor scan. It reports findings without blocking builds or releases, with remote scoring, telemetry, and dependency checks disabled. To focus on new findings compared with `main`, run `npm run doctor -- --scope changed --base main`.

Lotse uses Tauri 2, React, TypeScript, and a Rust backend, with a bundled agent runtime. See the [testing reference](docs/REFERENCE.md#warning-checks) for browser, native WebKit, production, and OAuth integration checks.

## Documentation

- [Usage and development reference](docs/REFERENCE.md) — task behavior, automation, browser, sandbox, integrations, storage, and checks.
- [MCP OAuth setup](docs/REFERENCE.md#oauth-mcp-servers) — connect services such as Slack and Figma.
- [macOS builds and releases](docs/REFERENCE.md#small-macos-dmgs) — package installers and publish versioned downloads.
- [Marketing website](docs/README.md) — preview the site, refresh screenshots, and configure GitHub Pages.

The screenshots show the actual Lotse interface with sample project data.
