# Working in this repository

- This is nimbi's GUI: a built page the desktop opens with `--gui <dist folder>`. The project-wide handoff and
  design live in the kernel repository: read `../nimbi-kernel/docs/HANDOFF.md` first, then
  `../nimbi-kernel/docs/DESIGN.md` (§10 is the GUI).
- When a commit changes the state of the project, update that HANDOFF in the same change.
- The GUI holds no behaviour: everything goes through the core's window (`src/core.ts`) and the desktop's small
  bridge (`window.nimbiDesktop`). A new GUI must need no change in the core or the modules.
- Colours, glass, spacing and layout sizes live in `src/theme.css` only; the other files use its names.
- The GUI is expected to be rebuilt many times: tag every version that was tried (`gui-v1`, `gui-v2`, ...) and
  keep the mockups agreed with the owner in `design/`.
- The token arrives after `#` and is taken out of the address at once; never log or store it.
- Never commit or display secrets or the owner's private information. Never use `--no-verify`.
- English for code, comments and docs.
