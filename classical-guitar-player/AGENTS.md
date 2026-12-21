# Classical Guitar Player project instructions

- Keep the app fully local and usable offline. Do not add runtime dependencies, CDNs, or network calls unless explicitly requested.
- Preserve relative file paths for scripts, styles, fonts, library files, and tools.
- Make small, focused changes. Prefer editing one file or one feature at a time.
- Do not edit generated scan drafts or `library/review/source` unless explicitly requested.
- Do not run `tools/build-scan-drafts.cjs` unless explicitly requested; it overwrites generated draft files.
- After changing score syntax, library parsing, measure lengths, or playback timing, run:
  `node tools/check-library.cjs`
- After changing font assets, regenerate `js/offline-font-data.js` with:
  `node tools/build-offline-fonts.cjs`
- Preserve the existing text-score format, two-voice behavior, A4 preview/print geometry, and Leland/Academico font fallbacks.
- Back up or version `library/` before broad edits; it stores the user's scores.
- Treat `ENGRAVING-ROADMAP.md` as the long-term reference. Do not attempt a full rewrite of the engraving architecture in one change.
- Review every score/export change against printed source material; syntax checks do not verify musical correctness.
- Explain which files were changed, which checks were run, and any remaining risk.
