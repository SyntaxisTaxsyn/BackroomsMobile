# Fluorescent Depths

A first-person 3D Backrooms game. Every run generates a connected maze. Follow the exit signal to the green pad while a shadow figure tracks you through the corridors of Level 0. The pad leads straight to Level 1, the Poolrooms. Cross the tiled walkways or wade through the pools to reach the final exit.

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

Run `npm.cmd run build` to build into `dist/`.
