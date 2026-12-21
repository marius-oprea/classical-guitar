CLASSICAL GUITAR PLAYER — LOCAL VERSION

Run:
1. Extract the complete folder if it is in a ZIP file.
2. Keep the folder structure unchanged.
3. Double-click start-library.cmd to launch the local library server (Node.js required).
   Alternatively, open index.html and choose the library folder when prompted.
   The folder picker may be read-only in browsers without directory write access.
The server loads library/*.txt and library/review/review_*.txt and saves edits
to their respective folders.

No npm install or internet connection is required.
Musical symbols use Leland in the playback score and song editor.
Academico is used for score text, including tablature, tempo markings and labels.
Leland uses SMuFL symbols. Vector shapes remain available if a font fails to load.
The editor preview uses A4 portrait pages. Choose Fit width or a larger zoom
under the preview. At larger zoom levels, scroll horizontally to see the rest
of the page. Resize vertically to see more, and use the page buttons to navigate.
Playback continues across score rows. Use the row buttons to navigate.
Under Staff & tablature, choose Moving playhead for a stationary score row
or Scrolling score for a fixed playhead. Both modes include the count-in.
See ENGRAVING-ROADMAP.md for research and proposed professional engraving tools.
The assets folder contains Leland for music notation and Academico for score
text, plus Leland's engraving metadata.

For double-clicked local pages, js/offline-font-data.js contains copies of the
fonts used by the score to avoid browser restrictions on local font URLs.
After replacing those fonts, regenerate this file with
  node tools/build-offline-fonts.cjs
Node.js is only needed for regeneration.
The score and editor scripts and styles are loaded using relative file paths.

Scores are loaded from library/*.txt. The local server saves edits to those
files. Back up the library folder to back up your scores.

Volume 1 excerpts and scan drafts
The Parkening files contain Studies 1–15, Air (J. Haydn), Waltz in A Minor,
and Duet One from the supplied Volume 1 scan. Practice tempos, including 72 BPM
where used, are editorial settings for practice. Check printed tempo markings
when they are available. The metronome starts enabled and can be switched off.
Duet One uses the two score voices for the student and teacher parts.

The Song menu also groups optical recognition results under Scan drafts.
These are page or recognition segments, including exercises, rhythm examples,
duets and pieces. They are NOT verified complete transcriptions. Recognition
can miss or misread pitches, rhythms, voices, markings and barlines. Some
durations are adjusted to fit bars and voices beyond two may be omitted.
Compare each draft with the printed page before using it. The source MusicXML
is retained in library/review/source; manifest.json lists the generated files.
Volume 2 has not been processed in this update.

For two simultaneous lines on one staff, add `voices: polyphonic` to the
header and use `v2:` for the second line. Without this header, the second line
remains an audible teacher part. Explicit stem and beam hints include `@up`,
`@down`, `@bb`, `@bc` and `@be` for beam beginning, continuation and end.
To regenerate scan drafts from the retained MusicXML, run
  node tools/build-scan-drafts.cjs
This overwrites the generated draft files. Copy any edits you want to keep first.

Meter changes
Place the text cursor inside a measure and select a time signature in the
editor. The new meter applies from that measure until the next change.
The first measure uses the time header. Later changes use a marker such as
  [5] {3/4} E2:3 |
Put changes in voice 1. Voice 2 follows the same meter. Existing note lengths
are preserved, so adjust them if the measure diagnostics report a mismatch.

Preview editing
Enable editing and Preview click edit, then select a note in the preview.
Marking and duration tools update that note's text immediately. Click the
same marking again to remove it. Tempo words selected this way apply from
that note onward. Use Apply to update the playback score.

To validate score syntax and measure lengths, run
  node tools/check-library.cjs
The checker reports a pre-existing measure-length warning for the older
p2_scale_a_minor starter file. Syntax validation does not verify pitches against
the printed score.

Files:
- index.html
- css/app.css
- js/audio-samples.js
- js/app.js
- js/font-loader.js
- js/offline-font-data.js
- assets/ (Leland and Academico fonts, plus Leland metadata)
- LICENSES/ (font license files)
