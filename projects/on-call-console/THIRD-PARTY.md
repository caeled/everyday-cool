# Third-party components — The On-Call Console

- **A-Frame 1.7.0** (https://aframe.io) — loaded from the A-Frame CDN
  (`https://aframe.io/releases/1.7.0/aframe.min.js`), MIT licensed. The room's
  WebXR scene, laser controls and raycasting are A-Frame's; everything built
  on it here is original to this project.
- The ping field uses the visitor's browser `fetch` against the five listed
  hosts directly from the page — no proxy, no third-party service, and the
  results are the browser's own.
- The PowellTec tool scripts composed on the deck are Steven Powell's own
  instruments, carried over from the flat On-Call Console.
