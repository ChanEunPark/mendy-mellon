# Mendy — Camera and projector prototype

**[Open the live prototype](https://mendy-mellon.onrender.com/)**

- [Camera station](https://mendy-mellon.onrender.com/?mode=camera)
- [Projector output](https://mendy-mellon.onrender.com/?mode=projector)
- [Area presets and connections](https://mendy-mellon.onrender.com/?mode=setup)

## Using the equipment

1. Open the camera station on the laptop connected to the USB camera. Click **Start station camera**, allow camera access and select the camera. Keep this page open.
2. Open the projector output on the same public site. Move it to the projector display and enter fullscreen. Settings provide position, scale and four-corner alignment.
3. Open the main public URL on a phone. Follow Preview → camera alignment → draw around the damage → Set Area → confirmation → Color / Pattern / Patch → Print / Save Image.
4. Keep the garment, camera and projector fixed after alignment. Devices using the public site need internet access, but do not have to share Wi-Fi.

The camera viewport uses live video only. Before frames arrive it displays a dark waiting screen. The projector remains entirely black until an area is confirmed and the user reaches Color. Returning to confirmation or drawing hides projection again. Exported PNGs also use opaque black outside the repair area.

## Latest nine Figma designs

Updated from the supplied SVG exports on December 8, 2026:

- Preview: `2972:5814`
- Camera alignment: `2919:14338`
- Empty drawing: `2922:14394`
- Drawing with a contour / Set Area: `2931:2471`
- Filled area confirmation: `3015:5952`
- Color: `2939:2578`
- Pattern: `2949:652`
- Patch: `2960:5527`
- Print / Save Image: `2967:5648`

The original Figma paths, outlined typography, borders and button artwork are retained. Accessible HTML hit areas align with the exported controls. Empty drawing displays Next; a drawn contour switches to the drawn-state export and Set Area. Camera views start at y=0 with a 393 × 600 coordinate system. Tabs are 48px high at y=363; swatches start at y=435. The final preview uses x=32, y=32, width=329, height=503.044, with Print at y=706 and Save Image at y=768. There are no added navigation buttons on the final screen.

The phone UI fills widths up to 480px and scrolls vertically on shorter screens. The source frame, camera, drawing and controls scale together to preserve normalized coordinates.

Original exports are in `references/figma`. Run `python3 scripts/prepare-figma.py` to regenerate prepared assets and projection tiles. The existing damage-region metadata is retained separately. The Preview screen uses the latest exported rack illustration.

## Customization and area presets

Each category has 16 choices. Patterns retain the Figma stitch geometry and receive procedural thread bodies, shadows, highlights and fine fiber lines. Changing thread color, pattern or patch fill updates the projection independently. This approximates the supplied thread-texture reference; it is not a photographic thread scan.

Prepared area groups are left long tear (30 × 14 cm), upper right tear (11 × 7 cm), and lower right tear (20 × 10 cm). These supplied measurements are labels, not physical projector calibration. Presets use contours traced in the reference garment framing and must be aligned to the actual garment. They can be selected individually or together in setup or projector settings. Freehand areas retain their drawn geometry; no automatic tear recognition is implemented.

The brush and eraser share the adjustable thickness control. Undo / Redo preserve edits and erasures. Set Area closes and fills the contour. The final PNG uses the selected patch and stitches on black; Print uses the browser dialog, or relays the reference to the camera laptop when using the station feed.

## Hosting and local development

Render runs the Node server using `render.yaml`. The server supports `PORT` and `RENDER_EXTERNAL_URL` / `PUBLIC_URL`, exposes `/health`, and maintains the real-time event stream. Pushes are stored on GitHub; if no automatic deployment is triggered, use Render's **Manual Deploy → Deploy latest commit**.

For local use, run `node server.mjs` with Node 22 or later, then open http://localhost:4173. No dependencies need to be installed. For phones on the local network, use the address shown on the camera station instead of localhost.

This is one shared studio session. Visitors to the public site share its selection state and receive the camera feed while the operator is broadcasting. State, frames and print references are in memory and reset when the server restarts. Free hosting can pause when idle and take about a minute to wake. Keep the camera laptop on during broadcasting. Camera permission and physical projector focus, brightness, scale and alignment need an equipment check.

## Validation

JavaScript syntax checks pass. All nine prepared SVGs were checked against their source exports: original path geometry and styling are unchanged. Palette counts are 16 / 16 / 16. Browser inspection covered Preview, camera alignment, empty drawing, drawn state, filled confirmation, all three customization screens and the final Print / Save Image layout. Tests exercised Set Area, Back, tool selection and cross-tab palette selection without application console errors. Phone-width behavior was previously verified at 390px and 430px. Actual USB capture and optical alignment require connected equipment.

## Phone viewport layout

The first five screens use the compact tutorial and translucent camera instruction layout. The phone shell follows visualViewport resize/scroll and safe-area insets; the page never scrolls. Footer controls stay within the visible viewport. The tutorial scales down to reserve footer space. Camera views retain full width and crop vertically when necessary; drawing coordinates map back to the unchanged 393 × 600 projection space. The crop stays fixed during an active stroke. Instructions intercept touches so they cannot start a stroke. Later palette footers also follow the available height.

Verified at 320 × 480, 390 × 600 and 430 × 740 browser viewport sizes, including drawing and undo. Physical iPhone browser chrome and camera hardware still need device testing.
