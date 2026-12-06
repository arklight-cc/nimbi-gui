# nimbi-gui

The GUI of [nimbi](https://github.com/arklight-cc/nimbi-kernel): her room as the whole window. She stands in the
open place on the left with her name and what she said last under her; big tiles on the right (the call, chat,
character, voice and sound, sleep, put her out); small buttons at the top (settings, logs, DM, plans). Panels slide
in over the tiles. Light or dark follows the time of day unless chosen in the settings.

It is a built web page. `nimbi-desktop --gui <this repository>/dist` opens it and passes the core's window
address and a token after `#`; the page talks to the core only through that window (nimbi-kernel
`docs/PROTOCOL.md`) and to the desktop only through `window.nimbiDesktop` (moving the avatar in and out, closing).
Any other GUI page can be given instead.

    pnpm install
    pnpm build      # dist/
    pnpm test

- `src/theme.css`: the two sets of colours (light, dark), the fonts, spacing. A new look is a change of this file.
- `assets/`: copied into `dist/` at build. `fonts/` (shipped); `room-morning.jpg`, `room-day.jpg`, `room-evening.jpg` and `room-night.jpg`, her room's
  pictures, are the owner's own and not in the repository (without them the room is a soft gradient).
- `src/i18n.ts`: the GUI's own words (Japanese, English). Its language follows the system.
- `design/`: the mockups agreed with the owner. Every version tried is tagged (`gui-v1`, ...).

License: AGPL-3.0-or-later.

## Third-party parts

- Fonts, SIL Open Font License 1.1 (licences beside them in `assets/fonts/`): [Syne](https://gitlab.com/bonjour-monde/fonderie/syne-typeface), [Zen Kaku Gothic New](https://github.com/googlefonts/zen-kakugothic), [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono).
- [Material Symbols](https://github.com/google/material-design-icons) (Outlined, 24 px): Apache-2.0 (`icons/LICENSE-MaterialSymbols.txt`). The icons the page uses are in `icons/` and copied into `dist/index.html` at build.

The layout follows a design the owner made with Google Stitch.
