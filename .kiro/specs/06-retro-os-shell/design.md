# Design: Retro OS shell

## Components
- `<VHSFrame mood>`: rainbow-edged CRT bezel, scanline and vignette overlays (`pointer-events:none`), and on-screen display.
- `<VCRBoot onBoot(os)>`: tapes, deck, PRESS START, challenge badge.
- `<Rewind from to onDone>`: CSS band-shift and tracking-noise animation, 1.5 s. A fade with reduced motion.
- `<Desktop skin>` uses a skin adapter: `{ Window, Menu, Taskbar|MenuBar, Icon, Button, Dialog }`.
- `skins/os98`: bevel CSS classes (`raised`, `sunken`), gradient title bars, Start menu.
- `skins/phantom8`: pinstripe title bars, close and zoom boxes, ghost menu, control strip.
- `skins/pilot`: LCD panel, launcher grid, writing strip, hardware buttons.
- `WindowManager` state: `{windows: [{id, app, x, y, w, h, z, minimized}], focusId}`. It is pure reducer logic in `core/` so it can be property tested.
- `AlertOverlay`: subscribes to the Mailbag. When a genuine page in 300–399 arrives for the user's area, it pauses the frame and renders Clear Channel.

## Visual tokens
- VHS palette: #000, teal #49c5b6, pink #ff9398, and a rainbow edge.
- GhostOS 98: desktop #127a76, chrome #c3c3c3, title gradient #0a1f6e → #2a8f9f.
- Phantom System 8: desktop pattern #5c6aa6 / #6574b0, chrome #dedede, menu bar #ececec, highlight #1a1a8a.
- GhostPilot: body #9da299, LCD #a9b98f, ink #1c2414.
- Fonts: Pixelify Sans (chrome), VT323 (CRT and Nixie), Special Elite (paper), Big Shoulders Display (VHS titles).

## Reference designs
See `/designs/retro-os/*.dc.html`. Each opens directly in a browser. Screens 1–23 map to the apps above.

## Correctness properties
1. **Focus:** after any sequence of open, close and focus actions, exactly one window is focused when at least one window exists.
2. **Z-order:** z values of open windows are unique, and the focused window has the highest z.
3. **State survives switching:** for any app state S, `switchOS(S, os)` keeps the mailbag, keys and open pages unchanged.
4. **Alert priority:** whenever a genuine emergency page for the user's area is present and unacknowledged, the overlay is visible, whatever the window state.
5. **Reduced motion:** with Plain mood or reduced motion, no animation lasts longer than 200 ms and no static overlay is rendered.
6. **Broadcast carousel:** for any set of pages on the Ghost Broadcast carousel and any current page, the next page is the next higher page number, or the lowest after the highest. So one full cycle shows every page exactly once and no page is ever skipped.
