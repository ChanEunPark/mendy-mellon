# Mendy — Camera and projector prototype

## Open the live prototype

**[Open Mendy on your phone or computer](https://mendy-mellon.onrender.com/)**

- [Camera station — open on the laptop connected to the USB camera](https://mendy-mellon.onrender.com/?mode=camera)
- [Projector output — move this window to the projector display](https://mendy-mellon.onrender.com/?mode=projector)
- [Area preset selection](https://mendy-mellon.onrender.com/?mode=setup)

These are public HTTPS links. Visitors do not need the same Wi-Fi. Start the station camera to provide the garment video; the laptop must remain on while broadcasting. The free server may take about a minute to wake after being idle.

[Deploy to Render](https://render.com/deploy?repo=https://github.com/ChanEunPark/mendy-mellon)

## Public website deployment

Use **Deploy to Render**, sign in, and deploy the free web service defined in `render.yaml`. The current deployment is live at https://mendy-mellon.onrender.com/. Render reports the deployment as Live; browser checks confirmed public page access and synchronized projector output.

Open the public URL on a phone. On the camera laptop, open the same URL with `?mode=camera` and start the USB camera. Open `?mode=projector` on the projector display. The public HTTPS address replaces localhost and local Wi-Fi addresses; all devices must use the same deployed server. The camera laptop still needs to stay on with its camera page open.

This prototype is one shared studio session. Anyone using the public site participates in that same session, including receiving the camera feed while the operator is broadcasting. State, images and print references are held in memory and reset on server restart. Free hosting may pause when idle, making the first visit slower.

The server supports the hosting provider's `PORT` and public URL, exposes `/health`, and sends keep-alives for real-time updates. No database or paid service is required for this demo.

---

# Mendy — Figma prototype

Run `node server.mjs` from this folder, then open http://localhost:4173.
No package installation is needed.

## The eight supplied screens

The phone interface uses the original Figma vector exports at their exact 393 × 852 coordinate system. The original photo crop, outlined DM Sans lettering, all icon paths, button silhouettes, shadows, colors, borders and spacing are preserved. The original tutorial GIF is also exported from Figma. The interface scales proportionally to fit smaller viewports without reflowing the supplied design.

The controls are accessible HTML buttons over the original vectors. The drawing canvas is inserted at the photo’s original paint order, so the original tool icons and alignment marks stay above the live camera. Original colors, stitch vectors and patch shapes replace the previous approximations. Text is rendered using the original exported glyph outlines, which avoids font-loading substitutions; accessible text labels remain in HTML.

Source exports are retained in `references/figma`. `python3 scripts/prepare-figma.py` regenerates the prepared assets, deduplicating the embedded original photographs without modifying their pixels or image transforms. Color, Pattern and Patch all start with the first swatch selected. User selections persist when switching tabs, and starting a new session resets all three selections to the first swatch.

| Screen | Figma node |
| --- | --- |
| Tutorial | 2972:5814 |
| Camera alignment | 2919:14338 |
| Draw | 2922:14394 |
| Area confirmation | 2931:2471 |
| Color | 2939:2578 |
| Pattern | 2949:652 |
| Patch | 2960:5527 |
| Save / Print | 2967:5648 |

For direct development inspection use `?screen=0` through `?screen=7`. These are URL parameters, not extra controls on the supplied screens. The original confirmation example is visible when inspected without user input; a real drawn area replaces that example during the normal flow.

## Equipment demo

1. Connect the fixed camera via USB and projector via HDMI to the same laptop. Configure the projector as an extended display.
2. Open http://localhost:4173/?mode=camera on the laptop. Start the station camera, allow camera access and select the USB camera. Keep this page open. Starting the feed switches the phone interface to the actual station camera.
3. Move http://localhost:4173/?mode=projector to the projector display and enter fullscreen. Adjust position, scale and four-corner perspective alignment using the operator controls. Keep the rack, garment, projector and camera fixed after alignment.
4. Connect the phone to the same Wi-Fi and open the local address displayed on the camera station. No phone app or phone camera permission is needed. School Wi-Fi must allow devices to communicate; otherwise use a local router/hotspot.
5. Draw a closed outline and continue through Color, Pattern and Patch. The projector receives changes in real time. The phone displays the actual physical projection in its camera feed; no second digital patch is composited over that feed.
6. Save Image uses native file sharing where supported, otherwise downloads a PNG. The browser does not silently write into Photos.
7. In station-camera mode, Print sends the reference to the laptop; click **Print reference from phone** on the station and select the connected printer in the system print dialog. In demo mode Print opens the local system print dialog directly.

Optional connection configuration is available only at http://localhost:4173/?mode=setup. The eight phone designs contain no added logo, step title, connection badge or settings button.

## Operational limits

The local prototype has one shared studio session, no sign-in, and an approximately 6 fps JPEG relay. Use a trusted local network. Anyone able to reach the server can access the feed and change the shared session. Camera frames are held in memory and expire after 3 seconds; the latest print reference remains in memory until server restart. The camera station needs localhost or HTTPS for USB camera permission. The phone can receive the relayed camera over local HTTP.

The brush draws a hollow outline using the selected thickness. Set Area closes and fills the user’s actual contour at its original camera coordinates; it does not fill on pointer release. The eraser removes only the pixels under its stroke, using the same thickness control. This does not automatically segment fabric tears. Physical projector focus/brightness, optical calibration, phone Wi-Fi and the actual printer must be checked with the equipment.

## Validation

Both JavaScript files pass syntax checks. All eight prepared SVGs were compared with their source exports: every original path, fill, stroke and glyph outline is unchanged. Palette counts are 16 / 16 / 16 following the updated Color and Patch exports. All eight screens were inspected in the browser, including changed selections and the exact 393 × 600 camera and 40 × 40 drawing control dimensions. No browser errors were logged. Pointer-event checks cover a closed freehand region, normalized camera coordinates, erase and pointer cancellation.


## Drawing tools and thickness states

The drawing states follow Figma nodes `2922:14394`, `2931:2471` and `3012:5896` plus the supplied screenshot. The existing exported slider vector moves 40 design pixels inward when expanded; its original knob moves vertically with thickness. The newly supplied node had copying/exporting disabled at implementation time, so its open state uses the existing original vector geometry and the supplied visual reference. No export restrictions were bypassed.

Tap the left edge slider handle to expand it. Drag vertically to change brush/eraser diameter from 1 to 64 design pixels. The slider opens on pointer-down, supports the same drag gesture, and collapses on pointer release. Drawing also collapses it. The chosen tool has the selected border shown in the reference; disabled Undo/Redo icons are dimmed. Undo/Redo store complete drawing operations, including partial erasure. Changing thickness affects future strokes only. Pointer cancellation discards the unfinished stroke.

Direct inspection: `?screen=2` is the empty drawing state, `?screen=3` is the example area state, and `?screen=8` is the expanded thickness state with an example outline. The last is an editing state, not another step in the main flow.

Browser verification covered painting a stroke, opening/dragging the thickness control (44 to 21 pixels), erasing through the middle of a stroke, Undo/Redo of that erasure, drawing at the smaller width, switching tool highlights and continuing while retaining the mask. No application console errors were logged.


## Set Area flow

The draft drawing screen has the full-width **Set Area** button from the updated screenshot. Before confirmation, brush strokes remain outlines, including closed loops. Set Area validates that there is a drawn contour with usable area, closes its boundary and fills the centerline geometry without expanding to a preset rectangle, circle, example shape or fixed size. The confirmation screen then shows **Back / Next**. Back returns to the same editable outline. Eraser strokes remain subtractive after filling, and Undo/Redo retain the drawing/confirmed state.

Default outline width is 8 design pixels. The logarithmic thickness control keeps thin widths easy to adjust while retaining the original middle thumb position for the default width. The new button uses locally bundled DM Sans SemiBold.

Validation: hollow-versus-filled rendering, preservation of all supplied contour coordinates, and area scaling (a contour half as wide/high produces one quarter of the area) passed. Browser checks verified Set Area to filled confirmation and Back to the original outline; no browser errors were logged.

## Fixed-photo damage fitting

The current reference photograph has five manually traced visible damage regions in `public/assets/figma/damage-regions.json`. When a draft outline overlaps a registered damage core by at least 20%, Set Area uses that region’s registered contour. Several overlapping damage regions may be selected together. A selection that does not match a registered region keeps the user-drawn contour. Eraser operations remain subtractive after fitting.

The requested “2 mm in the photo” is implemented as a **reference image display margin**, `2 × 96 / 25.4 ≈ 7.559` design/CSS pixels on the 393 × 600 camera image. The boundary is expanded with round joins by that radius, without changing the photograph or UI. This is explicitly not a measured 2 mm allowance on the physical garment. Its apparent physical size changes with display scaling/zoom. No physical scale was supplied or inferred.

This fitting is enabled only for the exact bundled demo photograph. Live station video retains the freehand workflow until its framing has been separately registered; applying a fixed-photo map to a different camera crop would misplace the areas. This is a manually registered reference map, not trained damage segmentation.

Validation covers matching an individual left tear, two separate right tears, empty selections, normalized bounds and the declared display margin. Browser validation confirmed that the example outline fits the actual left-hand damage group with the expanded boundary, and logged no errors.


## Updated Color / Patch palettes

The latest exports for Figma nodes `2939:2578` and `2960:5527` replace both earlier screens. Color now has 16 choices and the same 363px sheet top / 379px tab top / 443px swatch top as Pattern and Patch. Patch 3 now uses the original ivory fabric and warm stitch combination from the new export. All vector colors and outlines come from the updated Figma assets, including palette data used for projection. No swatch is initially selected in any of the three categories; a selection appears only after clicking. Browser validation confirmed all 16 colors, the updated patch fill, empty initial selections, preservation across tabs and no console errors.

Latest preference: Color 1, Pattern 1 and Patch 1 are selected by default, including after starting a new session.


## Thread texture and Figma preset references

The standalone references `3032:872` (Color), `3036:7172` (Pattern), and `3032:873` (Patch) were visually inspected against the existing exported picker assets. Their 16 thread colors, 16 stitch designs, and 16 patch colors match the bundled palette and vectors.

The picker and projector now shade the original stitch paths with rounded thread bodies, a small underside shadow, a fine highlight and diagonal light/dark fiber lines. This is a procedural vector approximation of the supplied pale-blue thread reference, not a photographic thread scan. The selected thread color drives the body while the patch fill stays independent. Source Figma exports are unchanged.

Projection tiles render at 4× resolution with the original displayed pattern scale. Their fabric background fills the tile instead of repeating the irregular picker silhouette, preventing gaps between tiles. Source SVG requests are cached, and asynchronous changes use a captured selection and key check so older requests cannot overwrite a newer selection. The last completed tile remains visible while the next one loads.

Validation: JavaScript syntax check passed. Browser checks covered all 16 pattern buttons, pale-blue thread plus ivory patch projection, switching to the wave pattern, and no logged projector errors. Physical projector appearance still depends on the equipment and fabric.


## Three garment area presets

The setup page (`?mode=setup`) and projector settings offer the three photographed repair groups: left long tear (30 × 14 cm), upper right (11 × 7 cm), and lower right (20 × 10 cm), plus all three together. The left preset groups its three existing traced fragments into one repair selection. Preset definitions and supplied length/width measurements are in `public/assets/figma/damage-regions.json`.

Choosing a preset replaces the current repair mask, keeps the chosen colors and pattern, and sends the result to the projector. The setup preview link carries those choices into the phone confirmation flow. Direct links: `?preset=left-long&screen=3`, `?preset=right-upper&screen=3`, `?preset=right-lower&screen=3`, and `?preset=all&screen=3`. These photo contours are for the bundled garment framing. The supplied cm sizes are recorded measurements, not an inferred camera-to-projector physical calibration.

Browser checks covered each preset button, combined projection with three separated repair groups, photo confirmation alignment, and a subsequent color/pattern change across all three groups, with no logged application errors. JavaScript syntax checks passed.


## Opaque black output background

Projector output and exported PNGs use solid black outside the repair mask. PNG capture now renders the selected fabric and textured stitches without the garment photo, waits for the selected pattern image to load, and composites onto an opaque black canvas. The Save / Print result preview uses that same PNG for demo and live camera sessions. Operator calibration is applied to live projector output; the saved PNG retains the reference canvas coordinates.

Validation: JavaScript syntax check passed. Browser verification of the three-area flow through Patch → Next showed the generated PNG in the result screen with a black background and all three patterned repair areas.


## Projection starts at customization

Tutorial, camera alignment, drawing and area confirmation keep the projector canvas solid black. Pattern output starts only when a confirmed area reaches Color (step 4), and continues through Pattern, Patch and the result. Returning to area confirmation or drawing hides it again. The operator alignment grid follows the same visibility gate. The phone still shows its drawing and confirmation overlays.


## Camera-only garment viewport

The garment photo placeholder is hidden on all camera-backed screens. The default source is the station feed; legacy shared demo-source state is normalized to the station source. Without fresh frames, the viewport shows a dark waiting screen instead of the reference photograph. The demo-garment source switch is removed. Choosing an area preset keeps the current camera source. Freehand Set Area no longer snaps to damage traced in the old photograph. Prepared area presets remain available for a matching fixed framing.

Validation: syntax check and browser inspection of alignment and drawing screens confirmed the photo is absent, with the waiting message, framing marks and drawing controls visible. Live USB camera capture requires connected hardware and browser camera permission.


## Full-width phone camera and updated buttons

The phone interface now scales to viewport width rather than shrinking to fit viewport height. Camera view, overlays, drawing coordinates and controls share the same scale. Phone widths up to 480px fill edge to edge; desktop preview width is capped at 480px. Short viewports scroll vertically to keep the full interface reachable. Bottom Back / Next / Set Area controls use the supplied reference's 48px design height at y=772, retaining their bottom edge at y=820. Original footer artwork is covered so labels and hit targets match.

Validation: browser measurements at 390px and 430px showed matching camera/viewport widths, zero horizontal overflow, and working Next navigation. Syntax check passed and no browser errors were logged.
