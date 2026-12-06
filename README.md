# nimbi-gui

The GUI of [nimbi](https://github.com/arklight-cc/nimbi-kernel): one window of frosted glass with a menu across
the top (home, character, voice and sound, logs) and the character's avatar inside it on the home page, with a
button to put her out on the desktop and back.

It is a built web page. `nimbi-desktop --gui <this repository>/dist` opens it and passes the core's window
address and a token after `#`; the page talks to the core only through that window (nimbi-kernel
`docs/PROTOCOL.md`) and to the desktop only through `window.nimbiDesktop` (moving the avatar in and out, closing).
Any other GUI page can be given instead.

    pnpm install
    pnpm build      # dist/
    pnpm test

- `src/theme.css`: every colour, the glass, spacing and size. A new look is a change of this file.
- `src/i18n.ts`: the GUI's own words (Japanese, English). Its language follows the system.
- `design/`: the mockups agreed with the owner. Every version tried is tagged (`gui-v1`, ...).

License: AGPL-3.0-or-later.

## Third-party parts

- [Fluent UI Web Components](https://github.com/microsoft/fluentui) (`@fluentui/web-components`, `@fluentui/tokens`, with `@microsoft/fast-element` and `@microsoft/focusgroup-polyfill`): MIT. Bundled into `dist/main.js` with their notices.
- [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) (`@fluentui/svg-icons`): MIT. The icons the page uses are copied into `dist/index.html` at build.
- `tslib`: 0BSD; `@swc/helpers`: Apache-2.0.

Fluent is Microsoft's design language; nimbi is not a Microsoft product. The font is the system's (Segoe UI on Windows); none is shipped.
