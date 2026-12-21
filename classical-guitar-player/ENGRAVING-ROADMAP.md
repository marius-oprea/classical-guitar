# Classical guitar engraving roadmap

## Implementation status

The editor now includes measure-based score interchange, MusicXML import and
export for supported guitar notation, automatic spacing and collision handling
for chord seconds, simultaneous voices, markings and note names. Page layout
controls include margins, system spacing, manual system/page breaks, final-system
justification, facing pages, title pages, running headers and reusable templates.
The editor also supports placement offsets, range transposition, undo/redo,
project files, IndexedDB draft recovery, score checks, SVG page export and A4
printing through the browser PDF dialog.

The remaining work is substantial. Collision handling is heuristic and does
not cover every slur, accidental, technique or cross-voice interaction.
MusicXML supports up to two voices or parts and a subset of markings. Key
changes, complex tuplets, multimeasure rests, full span editing, detailed
playback for every technique, and automatic page-turn optimization remain
incomplete. SVG export is per page. Review every imported score and printed
page before publication.

## Page format

The preview uses A4 portrait, 210 × 297 mm. A4 is a practical default for
international printing. Published scores vary in trim size. A catalog lists
Bèrben's *Musikones*, Op. 107 at 23 × 32 cm, and another classical guitar
edition is explicitly sold in DIN A4. Hal Leonard's classical guitar anthology
is also listed as DIN A4. The available examples do not establish
which size is statistically most common across all publishers.

- [Bèrben catalog entry](https://windmusic.org/index.php?lvl=notice_display&id=16318)
- [DIN A4 classical guitar edition](https://www.musicstore.com/en_OT/EUR/Acoustic-Music-Books-Classical-Guitar-Works/art-NOT0015570-000)
- [Hal Leonard Classical Guitar Anthology](https://www.thomann.co.uk/hal_leonard_classical_guitar_anthology.htm)

## Current foundation

The app already has a text score editor, staff and TAB rendering, two voices,
basic beaming and tuplets, accidentals, guitar annotations, playback and
paginated preview. The current layout uses a fixed base measure width and up to
four measures per system, with limited stretching of shorter systems.
Professional engraving needs more control over
spacing, musical semantics and final output.

## Priority 1 — Reliable engraving and output

The editor now includes closing barline styles and a whole-score A4 print
action. PDF file export, automatic collision resolution and MusicXML
interchange remain future work.

1. **Structured score model.** Represent measures, voices, pitches with
   spelling, durations, ties, articulations and guitar positions independently
   of the text syntax. Preserve written and sounding pitches, including the
   guitar's octave transposition, capo and alternate tunings.
2. **Automatic spacing.** Compute minimum distances for accidentals, ledger
   lines, chords, grace notes, fingerings and slurs. Distribute rhythmic space
   across each system, choose system breaks and justify pages. Add collision
   checks and manual system/page breaks.
3. **Engraving controls.** Provide staff size, margins, system spacing,
   justification, line thickness and page templates. Allow local offsets and
   lock manual adjustments. Keep the preview and print geometry identical.
4. **Print and export.** Generate every page as vector PDF or SVG with embedded
   fonts or outlines. Add print range, page numbers, title/composer fields and
   a print preflight for clipping and missing glyphs. Export MusicXML for
   interchange and test round trips with other notation editors.

## Priority 2 — Classical guitar notation

5. **Fingering placement.** Support separate left-hand digits, right-hand
   p/i/m/a, circled string numbers and position indications. Place them
   automatically around notes and let the engraver override placement.
6. **Barrés and technique.** Give full and half barrés explicit start/end
   positions, Roman numerals and continuation lines. Add harmonics with
   sounding-pitch information, scordatura, slides, ligados, rasgueado,
   tambora and golpe with editable playback behavior.
7. **Independent voices.** Handle overlapping durations, rests, stem
   directions, displaced chord heads and cross-voice collisions. Keep TAB
   and staff linked while allowing independent display settings.
8. **Musical details.** Add courtesy accidentals, key/time changes mid-score,
   pickup bars, multimeasure rests, nested tuplets, flexible beams, repeat
   endings, navigation and expressive marks with proper span endpoints.

## Priority 3 — Editing and publishing workflow

9. **Direct editing.** Add keyboard note entry, selection ranges, copy/paste,
   undo/redo, transposition and property inspectors. Keep text and graphical
   edits synchronized. Warn about impossible string/fret combinations.
10. **Book preparation.** Add title and copyright pages, running headers,
    facing-page margins, page turns and reusable styles. Provide notation-only
    and notation-plus-TAB editions from the same score.
11. **Project files and recovery.** Version the project format, support
    explicit save/open, autosave and recovery, and preserve layout overrides.
12. **Validation.** Maintain reference scores covering dense counterpoint,
    barrés, harmonics, tuplets and page breaks. Test rendered geometry,
    MusicXML round trips, playback timing and printed page dimensions. Include
    keyboard access and readable controls in UI tests.

## Research and references

- [Dorico fretted-instrument fingering](https://www.steinberg.help/r/dorico-pro/6.2/en/dorico/topics/notation_reference/notation_reference_fingering/notation_reference_fingering_fretted_instruments_c.html)
  documents separate hand conventions and placement options.
- [Dorico guitar notation overview](https://blog.dorico.com/2019/09/introducing-dorico-3-condensing-guitar-notation-and-so-much-more/)
  covers fingering, string indicators, TAB and collision avoidance.
- [Werner on score software](https://www.thisisclassicalguitar.com/what-software-for-creating-scores/)
  highlights the importance of stable book layouts during revisions.
- [MusicXML page layout](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/page-layout/)
  defines page layout data for interchange.
- [MuseScore export handbook](https://handbook.musescore.org/file-management/file-export)
  describes PDF, SVG and MusicXML export workflows.

The numbered items describe the full target. See the implementation status
above for the features currently available and the remaining work.
