# Fluorescent Depths

A first-person 3D Backrooms game with procedurally generated mazes. Follow the green exit pads from the Backrooms into the Poolrooms, then through a shuffled cycle of the Service Tunnels, the Archive and the Concrete Atrium. The pursuer follows you in every level and gets faster as you go deeper. In the Poolrooms, use the dry walkways to keep your speed or wade across a basin to cut a corner.

## Play locally

Requires Node.js 20.19+ or 22.12+.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [the game](http://127.0.0.1:5173/) in a desktop browser with WebGL 2. Keep Vite running while you edit. CSS updates in place, and JavaScript and HTML edits automatically reload the page.

| Control | Action |
| --- | --- |
| W, A, S, D | Move |
| Mouse or arrow keys | Look |
| Shift | Sprint |
| Esc | Pause |

Select **Play with keyboard only** to play without capturing the mouse. The exit signal estimates the remaining distance along corridors.

## Learning autoplay

Select **Start autoplay** from the opening or pause menu to watch the agent play. It uses tabular Q-learning to adapt its choices about progress toward the exit, pursuer proximity, water, dead ends and revisits. It starts with access to the game’s maze and distance maps so it can exercise later levels early, and learns a policy shared across generated layouts. It moves through the same collisions and sprint rules as manual play.

The HUD shows cumulative exits, captures, timeouts, moves and the deepest level reached. The agent advances on exits and retries at Level 0 after a capture or four-minute timeout. **Pause** stops the run. Select **Take over** from the pause menu to resume manually. Training is stored locally in the current browser for that site, including when using the installed app offline. If storage is unavailable, training lasts for the current session.

## Game controllers

Connect a controller to your computer or pair it with your phone, then press a face button while the game is open. The game switches its hints and hides the touch controls when it receives controller input. If it does not switch, select **Use controller** from the start or pause menu, then press a face button. You can start playing while the game waits for the controller. Standard layouts and compatible four-axis layouts are supported when the browser exposes them.

On iPhone, if the Home Screen app does not see the controller, open the game directly in Safari, tap **Use controller**, then press Cross or A. The phone can be paired even when the browser has not exposed the controller to the page.

| PlayStation | Xbox | Action |
| --- | --- | --- |
| Left stick | Left stick | Move |
| Right stick | Right stick | Look |
| R2 | RT | Hold to sprint |
| Options | Menu | Pause or resume |
| D-pad and Cross | D-pad and A | Navigate and select in menus |

If a controller disconnects during play, the game pauses. Reconnect it, or resume with keyboard and mouse or touch. You can switch back manually in the start or pause menu.

## Mobile and installation

Hold your device in landscape. Drag the left joystick to move and swipe on the right side to look. Tap **Sprint** to toggle running and **Pause** to open the menu. Turning the phone upright pauses an active run.

On the deployed HTTPS site, use **Install app** in Chrome or **Share → Add to Home Screen** in iPhone Safari. The production app can play offline after its first successful online load. The service worker is enabled only in production builds so local development keeps Vite’s live updates.

## Deploy

Run `npm.cmd run build` to build into `dist/`. For a local production preview, run `npm.cmd exec vite preview -- --configLoader native` after building. Pushes to `main` build and deploy through the GitHub Actions workflow. In repository settings, set **Pages → Source → GitHub Actions**.
