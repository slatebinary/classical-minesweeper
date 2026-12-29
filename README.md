# Classical Minesweeper PWA

A clean-room, dependency-free recreation of the classic Windows 95-era Minesweeper experience, built as an installable Progressive Web App for GitHub Pages.

The key difference from ordinary Minesweeper is **no-guess generation**: after your first click, the app generates candidate minefields and accepts a field only if its internal deduction solver can finish the board without guessing.

## Classic difficulty presets

| Level | Board | Mines |
|---|---:|---:|
| Beginner | 9 × 9 | 10 |
| Intermediate | 16 × 16 | 40 |
| Expert | 30 × 16 | 99 |

## Features

- Windows 95-inspired grey bevelled UI, title bar, menus, counters, face button and classic number colours.
- Guaranteed first-click safety, including the eight surrounding cells.
- Guaranteed no-guess boards for all built-in difficulty levels.
- Mouse: left-click reveal; right-click cycles flag → question mark → clear.
- Touch Direct mode: short tap reveals; press-and-hold cycles flag → question mark → clear.
- Optional Precision touch mode for small screens: tap a tile, drag, or use the four-arrow pad to aim; check the live 3×3 preview and use the large Reveal or context-sensitive Flag buttons directly below. No popup is needed. Two-finger pinch/drag zooms and pans the board up to 3×; Fit resets to the whole-board view.
- Double-click a revealed number to chord-open surrounding cells when its flag count matches.
- F2 or the face button starts a new game.
- Synthesized reveal, marking, explosion, and win sounds with a persistent Sound on/off option.
- Optional tactile feedback (ON by default) on browsers/devices exposing the standard Vibration API, including supported Android browsers. iPhone/iPad currently shows the option as unavailable because iOS PWAs do not expose reliable programmable haptics.
- Persistent System, Light, and Dark themes while preserving the classic bevelled interface. System follows the device/OS preference live.
- Local play statistics, unlockable achievements, and JSON export/import (including iOS Share/Save to Files when available).
- Local best times for Beginner, Intermediate and Expert. The classic clock remains 000–999 for the first 999 seconds, then continues as minutes/seconds (and hours if needed) rather than stopping.
- Shareable statistics summary with native mobile sharing when available and a copy-to-clipboard fallback.
- PWA manifest and service worker for installability, offline play, and in-app update detection with Update now / Later controls.
- Works from a GitHub Pages project subdirectory; no absolute-path assumptions.
- No framework, package runtime, external CDN, analytics, cookies or server component.

## How the no-guess guarantee works

Mine placement happens after the first click. The clicked square and its neighbours are excluded from mine placement. Each candidate layout is then run through an internal solver that is allowed to use only deductions available from the visible puzzle state:

1. If a revealed number already has all of its mines marked, every other covered neighbour is safe.
2. If a revealed number needs exactly as many mines as it has unknown neighbours, those neighbours are mines.
3. The global mine counter is treated as another valid constraint.
4. Subset constraints are compared. If one numbered constraint is fully contained inside another, the difference can sometimes prove additional cells safe or mined.

If the solver reaches a state where no cell is logically forced before all safe squares are opened, the candidate board is rejected and another one is generated. The player is therefore never intentionally handed a board that requires a 50/50 guess.

## Run locally

The game uses ES modules and a service worker, so serve it over HTTP rather than opening `index.html` directly as a `file://` URL.

For example, with Python installed:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080/`.

## Test

Node.js is needed only for development tests; the game itself has no Node dependency.

```bash
npm test
npm run check
```

## Publish with GitHub Pages

1. Create a new GitHub repository, for example `classical-minesweeper`.
2. Upload **all files and folders from this package**, including `.nojekyll`, `src/`, `icons/` and `tests/`.
3. Commit them to the `main` branch.
4. In GitHub, open **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Select branch **main** and folder **/(root)**, then save.
7. After Pages deploys, open the URL GitHub provides. The app automatically works under a project path such as `https://USERNAME.github.io/classical-minesweeper/`.

### Updating the PWA

Each release must bump both `APP_VERSION` in `app.js` and `APP_VERSION` in `sw.js` (plus the package/version display). The service worker cache name is derived from that version.

Starting with v1.1.6, an installed copy checks for a newer service worker automatically after launch, every 30 minutes while open, and when the app returns to the foreground after at least five minutes. When an update is found, the app offers **Update now** or **Later**. **Help → Check for Updates...** performs the same check manually. Choosing Update now activates the waiting service worker and reloads the app; local achievements, best times, theme, sound and other settings remain in `localStorage` and are preserved.

The service worker intentionally does not call `skipWaiting()` during installation. This prevents a release from unexpectedly replacing the app in the middle of an active board. The app sends `SKIP_WAITING` only after the player chooses Update now. Because v1.1.5 and earlier did not have this update UI, the first transition to v1.1.6 may still require closing and reopening an older installed copy once; subsequent releases use the in-app flow.

## Project structure

```text
classical-minesweeper-pwa/
├── .nojekyll
├── app.js
├── generator-worker.js
├── index.html
├── manifest.webmanifest
├── styles.css
├── sw.js
├── icons/
│   ├── icon.svg
│   └── icon-maskable.svg
├── src/
│   ├── logic.js
│   └── version.js
├── tests/
│   ├── logic.test.mjs
│   └── version.test.mjs
├── LICENSE
├── README.md
└── package.json
```

## Legal / attribution

This project is an original clean-room implementation. It does **not** contain Microsoft source code, bitmap assets, executables, sounds, or other extracted Windows files. The visual treatment is an original CSS recreation inspired by the Windows 95-era interface.

“Windows” and “Minesweeper” may be trademarks of their respective owners. This project is not affiliated with or endorsed by Microsoft.

## License

MIT License. See `LICENSE`.

## v1.2.9

- Stabilises Precision mode: the window width is tied to the fitted board and available viewport, with fixed heights for the action buttons and selection status and a top-anchored layout. The board and controls no longer resize as selection coordinates, marks or action labels change.
- Makes the space outside the field in the 3×3 preview visibly distinct with a continuous high-contrast hatched background and no tile bevels; supports both light and dark themes.
- Uses one centrally aligned geometric triangle, rotated for all four directional buttons, so their appearance is consistent on iOS and other platforms.

## v1.2.8

- Moves the Precision tile actions directly into the control panel with two large, permanently visible Reveal and context-sensitive Flag buttons; removes the action popup and Tile actions launcher.
- A tap or drag only selects a tile, as do the directional arrows. The live 3×3 preview uses the available width. The flag button cycles flag → question mark → clear.
- Reveal and flag actions are checked against the selected tile and disabled while a board gesture or generation is in progress, or when the action is otherwise unavailable. Direct mode remains unchanged.

## v1.2.7

- A single tap or mouse click on an actionable tile in Precision mode immediately opens one enlarged 3×3 action chooser. Choose Reveal, the appropriate flag/question-mark action, or Cancel directly inside it; there is no intermediate action button or extra confirmation.
- Replaces the two permanent action buttons with one large Tile actions button for arrow-based navigation. Dragging, pinching and cancelled gestures never open the chooser.
- Retains the 400ms accidental-tap guard, validation against stale tile/board state, and unchanged Direct mode.

## v1.2.6

- Adds a mandatory second confirmation in Precision touch mode before revealing a tile, chording a number, placing a flag, changing it to a question mark, or clearing the question mark.
- Shows an enlarged 3×3 preview of the intended tile, its coordinates and current state, and separate Cancel and action-specific confirmation buttons; the confirmation is tied to that tile and game.
- Briefly disables the confirmation button to prevent rapid accidental double-taps. Cancelling leaves the board unchanged; flag cycling and Direct mode retain their existing behaviour.
- Disables the Precision Reveal button for a revealed number when no valid chord is available.

## v1.2.5

- Fixes a short-circuiting deduction bug that caused the no-guess solver to apply only the first forced-mine mark in a pass. All forced mines are now processed in the same pass, reducing unnecessary solver iterations during board generation.
- Adds regression coverage proving that every forced-mine candidate is evaluated, and that generated clue numbers match the actual neighbouring mines across all three built-in board sizes.
- Retains the existing deduction rules and mine-placement strategy; no change is made to the game's board layout rules or difficulty settings.

## v1.2.4

- Fixes false update notices: the app now offers an update only when a waiting service worker reports a valid semantic version strictly newer than the running app.
- Treats equal, older, malformed, or unverified worker versions as not installable; the version is checked again immediately before activation.
- Remembers a dismissed update across app restarts. A still newer release can be offered, and **Help → Check for Updates...** can explicitly show a previously dismissed release again.
- Keeps the active service worker's cache isolated from a waiting release's cache, preventing files precached by an unapproved update from leaking into the running version.
- Adds automated tests for numeric semantic-version comparison and update-notice eligibility.

## v1.2.3

- Simplifies Precision-mode navigation into a compact, fixed four-arrow D-pad that stays correctly grouped beside the 3×3 preview on narrow phones.
- Removes the crosshair's central plus mark and replaces the heavy target with four small corner brackets, leaving the tile centre unobstructed.
- Separates the primary Reveal / Flag buttons from the secondary Fit board control so the control hierarchy is clearer.
- Suppresses browser double-tap zoom on the game controls and adds a movement threshold before two-finger Precision zoom starts, reducing accidental zooming from rapid or slightly overlapping touches.
- Keeps the 3×3 preview centred on and updated with every crosshair movement.

## v1.2.2

- Adds large directional arrow buttons in Precision touch mode so the crosshair can be moved one tile at a time without repeatedly tapping the minefield.
- The 3×3 magnified preview now explicitly follows the currently selected tile as the crosshair moves by buttons, keyboard, or touch drag.
- Redesigns the Precision crosshair to be less heavy inside a tile, making the underlying cell easier to perceive.
- Automatically starts Precision mode with a sensible selected tile so the arrow controls are immediately usable after switching modes or starting a new board.

## v1.2.1

- Adds an optional **Options → Precision touch** mode while keeping Direct touch as the default.
- Precision mode selects a tile with a persistent crosshair instead of immediately opening it.
- Adds a magnified 3×3 preview and clear row/column/state readout for the selected tile.
- Adds large **Reveal**, **Flag**, and **Fit** controls. Flag cycles flag → question mark → clear, while Reveal can also chord a selected revealed number.
- Adds board-only two-finger pinch zoom and pan from 1× to 3×. **Fit** returns to the fitted full-board view; no permanent +/− controls are added, keeping the interface compact.
- Tap/drag moves the crosshair between tiles; keyboard arrows also move the precision selection one tile at a time.
- Keeps the selected tile visible when zoomed and preserves the existing dynamic full-board fit on narrow screens.
- Stores Direct/Precision preference locally.

## v1.2.0

- Extends the timer beyond the original 999-second ceiling while preserving the classic 000–999 presentation for the first 16m 39s.
- After 999 seconds the timer changes to `MM:SS`, and to `H:MM:SS` for games lasting an hour or more.
- Best times, win messages, JSON import, and accessibility labels now support times beyond 999 seconds.
- Adds **Help → Share Results...** plus a **Share Results** button in Achievements.
- The share summary includes games started/completed, wins and win rate, best streak, achievements earned, and best times for all three difficulties; a just-completed win is included when applicable.
- Uses the native iOS/Android share sheet where supported, with Copy/selectable-text fallback elsewhere.
- Corrects the README description of iPhone tactile support to match v1.1.9 behaviour.

## v1.1.9

- Removes the experimental hidden-native-switch haptic workaround on iPhone/iPad after real-device testing showed intermittent feedback.
- Keeps tactile feedback ON by default on browsers/devices that expose the standard Vibration API (for example, supported Android browsers).
- On iPhone/iPad, **Options → Tactile feedback** is now visibly disabled and labelled unavailable instead of pretending to offer reliable haptics.
- Restores the normal deterministic short-tap/long-press touch path on iOS, avoiding hidden controls that could interfere with gestures.
- Keeps visual pressed-state and optional sound feedback on iPhone/iPad.

## v1.1.8

- Improves iPhone/iOS tactile reliability by no longer changing a Minesweeper cell while WebKit is still tracking the hidden native switch used for haptics.
- On iPhone, both short-tap reveal and long-press flag/question actions now wait until the native switch has completed its direct-touch click, giving WebKit the best chance to emit its Taptic Engine tick.
- Adds a small fallback so the game action still completes if an iOS 18 WebKit click event is intermittently lost.
- Keeps the native switch technically rendered at near-zero opacity rather than fully transparent.
- Clarifies that iPhone web haptics remain best-effort because iOS does not expose a general-purpose vibration/haptics API to PWAs.

## v1.1.7

- Adds the directly tapped native WebKit `<input type="checkbox" switch>` fallback for iPhone/iOS 18+ haptic feedback on covered cells.
- Android and other supporting browsers continue to use `navigator.vibrate()`.
- iPhone haptics are limited to the system switch tick; custom vibration patterns are not available to web apps.
- Tactile feedback remains ON by default and switchable under **Options**.

## v1.1.6

- Adds automatic PWA update checks after launch, every 30 minutes while open, and after returning to the app following a longer background period.
- Shows an in-app **New version available** notice with **Update now** and **Later**.
- Adds **Help → Check for Updates...** for an immediate manual check.
- Update now activates the waiting service worker and reloads the app without requiring a normal Safari browsing step.
- Preserves achievements, best times, theme, sound and other locally stored preferences across application updates.
- Changes the service-worker lifecycle so new releases wait for user approval instead of unexpectedly reloading an active game.

## v1.1.5

- Expands **Help → Install App...** with device-specific Android instructions.
- Chrome instructions cover **Install app** and **Add to Home screen** variants.
- Adds Samsung Internet and Microsoft Edge installation guidance on Android.
- Keeps the existing iPhone/iPad Safari instructions and desktop-browser fallback.

## v1.1.4

- Adds **Options → Tactile feedback**, enabled by default and remembered between sessions.
- Touching a field gives a short tactile pulse on supported devices.
- A successful long-press mark uses a stronger two-pulse pattern; mine hits and wins use distinct patterns.
- Uses the standard browser Vibration API and safely does nothing on browsers/devices that do not expose haptics.
- Turning tactile feedback off immediately cancels any active vibration.

## v1.1.3

- Adds **Import JSON** beside Export JSON in the Achievements dialog.
- Restores statistics, derived achievements, and Beginner/Intermediate/Expert best times from this app's exported JSON format.
- Validates the backup before changing local data; malformed, oversized, incompatible, or foreign-app JSON is rejected without changing the current records.
- Requires confirmation before replacing local statistics and best times, and refreshes the Achievements and Best Times displays immediately after a successful restore.
- On iPhone/iPad the import button opens the normal Files picker through the browser/PWA.

## v1.1.2

- Fixes **Help → Install App...** so it always responds: native browser install when available, iPhone/iPad Add to Home Screen instructions otherwise, and useful manual fallback instructions on other browsers.
- Makes incorrect flags much clearer after a loss with a large high-contrast red X while retaining the underlying flag.
- Keeps classic counter behaviour: placing more flags than the mine total shows a negative counter (for example `-01`), with clearer accessibility text.
- Prevents iPhone long-press flagging from selecting nearby page text or opening a text-selection callout.
- Fixes pinch zoom on iPhone by fitting the board to the layout viewport rather than the changing visual viewport; zoom now enlarges the game block instead of being counteracted by cell resizing.

## v1.1.1

- Adds a persistent footer credit beside the version: “Dedicated to my daughter Lilly ♥”.
- Adds **System theme** alongside Light and Dark.
- System theme follows the OS/browser `prefers-color-scheme` setting and updates live if the system appearance changes.
- New installations default to System theme; existing explicit Light/Dark choices remain respected.
- Includes the dedication in the About dialog and achievement export metadata.

## v1.1.0

- Replaces the separate touch Reveal/Flag mode with direct gestures: short tap reveals, long press marks.
- Adds synthesized high-pitch reveal feedback, low-pitch marking feedback, mine explosion audio, and a short win fanfare.
- Adds a persistent Sound on/off option.
- Adds persistent Light and Dark themes (expanded with System theme in v1.1.1).
- Adds play statistics and achievements for wins, difficulty clears, streaks, completed games, and speed milestones.
- Adds achievement/statistics export as JSON, using the native share sheet for files when supported.
- Keeps the v1.0.2 dynamic full-board fitting for iPhone and other narrow screens.

## v1.0.2

- Dynamically fits the entire minefield to the current viewport on phones and narrow windows.
- Recalculates cell size after rotation and viewport resizing.
- Scales cell bevels, flags, mines, and wrong-flag marks for compact mobile cells.
- Keeps the classic 24–26 px cell size whenever the full board already fits.

