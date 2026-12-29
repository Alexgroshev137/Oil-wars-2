# Oil Wars 3D — prototype 0.1

This package preserves the existing Oil Wars 3 v1.10.20 game and adds an isolated Three.js experiment at `3d-prototype.html`.

## Run

Serve the folder over HTTP(S) (for example with GitHub Pages) and open `3d-prototype.html`. The page loads Three.js 0.160.0 as an ES module from jsDelivr, so an internet connection is required on first load.

## Prototype scope

- Real 3D hexagonal tile prisms with territory colors and visible side walls.
- Low-poly mountain clusters, conifer trees, water tiles, castles, towers and spearmen.
- Orthographic oblique/isometric camera.
- Pointer drag to pan, wheel/pinch to zoom, raycast tile selection.
- Conservative mobile rendering budget: pixel ratio capped at 1.5 and 1024px shadow map.

This is a visual/technical prototype, not yet integrated with the live OW state or game actions. The existing game files and rules are unchanged. Browser rendering and iPhone 11 FPS still need device testing.
