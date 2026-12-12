# MyTabs Engineering Directives & Workspace Rules

## 1. Studio Identity & Engineering Standards
- **Studio**: CODE & CHAOS (`we build stuff.`)
- **Maintainers**: Built by an independent collective of three developers. Never introduce individual personal names, handles, bios, or profile links anywhere.
- **Cost & Privacy**: 100% free forever (`$0.00`), local-first, offline-capable, zero telemetry, zero tracking, zero subscriptions, and zero account walls.
- **License**: Code & Chaos Source-Available View-Only License (All Rights Reserved).
- **Strict Writing Rules**:
  - Never include automated coding references, model names, or auto-generated code hints anywhere in code, comments, documentation, UI copy, or commit messages.
  - Never use em dashes or emojis anywhere in code, documentation, or UI strings. Use colons, commas, or standard hyphens instead.
  - Keep release notes and key highlights written in plain, trustworthy everyday language that anyone can understand.

## 2. Repository Boundaries (`website/` Isolation)
- Do **not** inspect, modify, stage, or commit anything inside `website/` or alter `.gitignore`.
- The `website/` folder belongs to the separate `Mytabs-website` repository managed in its own workspace chat.

## 3. Mandatory Concluding Lines: Website Sync & Web Extension Update
Whenever finishing any task, update, feature, bug fix, glitch fix, error fix, documentation edit, or release in this repository, the **last two lines** of the final response must clearly state:
1. Whether the separate `Mytabs-website` chat needs to update the portal website.
2. Directly below the website update line, whether Chrome/Edge users will get a new browser extension update (`Yes update` vs `No update`).

### Line 1: Website Update
Notify the user (and include a short one-line message they can pass to the website chat) **only** if the change alters any of the following:
1. **Product Specs & Counts (`src/data/productSpecs.ts`)**: Changing widget counts/types, app counts, wallpaper counts, or moving platform availability status (such as store listing links for Chrome, Edge, or Firefox).
2. **UI Redesigns or Visual Demos (`website/public/assets/` or `ScrollProofStage.tsx`)**: Changing the extension layout, visual theme, screenshots, or interactive demonstrations.
3. **Offline Fallback (`src/config/fallbackRelease.ts`)**: Only if fallback release defaults must be raised explicitly.

For minor releases, bug fixes, glitch fixes, error fixes, favicon/icon updates, documentation edits, or internal code improvements that do not alter counts, screenshots, UI design, or store availability, live version numbers and download links auto-sync from GitHub via `/api/release` and `api.github.com`.

Format:
> Website update: Tell the Mytabs-website chat to update the website (<short summary of changed counts, UI, or store links>).
or:
> Website update: No need to update the website (live releases auto-sync from GitHub).

### Line 2: Web Extension Update (Directly Below Website Update)
Directly under the `Website update:` line, always add one short line for the maintainer (never shown inside user-facing UI) confirming whether Chrome/Edge extension packages changed and will trigger the New Tab update notice:
- **Yes update**: When extension runtime files (`manifest.json`, `newtab.html`, `engine.html`, `styles.css`, `engine.css`, `js/*`, `assets/*`, `vendor/*`) changed and a release is published/updated so existing Chrome users see the update notice on New Tab and Edge Store needs the new ZIP.
- **No update**: When only `README.md`, `AGENTS.md`, tests, documentation, or internal repo tooling changed without changing the browser extension files.

Format:
> Web extension update: Yes update (<short summary of the new extension release or ZIP update>).
or:
> Web extension update: No update (<short reason, e.g., documentation/repo files only>).
