# Design system — Dose e Conduta ("Rótulo", 22/12/2026)

## Product context

"Dose e Conduta" is a single-page clinical reference used by emergency-room physicians during shifts. The main screen is the consulting-room desktop PC (1366×768); the phone comes second. Modes:

- **Pediatria** — weight-based pediatric doses (weight + age inputs).
- **Adulto** — adult emergency and general emergency-room drugs, with a ready-to-paste conduct line ("+ Conduta") and a discharge prescription text ("+ Receita").
- **Ficha** — a chart form that assembles the text of the attendance record.
- **Escalas** — clinical scores.

Jobs to be done: find a drug fast (search or category), read the dose at a glance, click once to add the conduct line to the chart, click once to add the item to the prescription, copy the text. Wrong-mode mistakes (pediatric vs adult) must be visually hard to make. All copy is Brazilian Portuguese.

## Idea

Ink on paper, like the label of an ampoule: black on white, square corners, condensed capitals for labels, the calculated dose as the largest thing on the screen. Colour is never decoration; it is only a code:

- **mode** — Adulto blue, Pediatria green (top stripe, active tab, selected row);
- **route** — VO green, IM/SC orange, IV purple (tag next to the drug name and an 8px stripe on the left of the card);
- **warning** — solid yellow tag with dark text; danger in red.

## Layout structure

- Sticky top bar: brand mark "D/C" and product name, weight (and age in Pediatria), search, mode switch, "Novo" (new patient), theme. From 980 to 1279px the product name is hidden and the mark stays.
- Desktop: categories always visible, results list on the left, the open card in the middle, the text panel (prescription or chart) on the right.
- Phone: one column, tab bar at the bottom, the home screen opens with the mark, the name and the revision date.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| --bg | #eceae4 | #0b0c0e | page background (paper) |
| --card | #ffffff | #141618 | cards, top bar, fields |
| --card-2 | #f2f1ec | #1e2124 | hovered rows, conduct-line preview |
| --text / --ink | #0d0f12 | #f3f2ed | text, borders of buttons and fields, solid buttons |
| --on-ink | #ffffff | #0b0c0e | text on solid buttons |
| --muted | #555a61 | #a6aab0 | labels, secondary text |
| --line | #cfccc3 | #30343a | dividers |
| --ph | #5f646b | #858b93 | placeholder (4.5:1 or more on --bg and --card) |
| --accent (Adulto) | #1747d1 | #8fb0ff | mode stripe, active tab, selected row, focus |
| --accent (Pediatria) | #00704c | #3fd6a0 | same roles in Pediatria |
| --warn-bg / --warn-text | #ffd60a / #161200 | same | warning tags |
| --perigo | #c8201a | #d9241d | danger tags (white text) |
| route VO | #17703c | #1b7f45 | tag background and card stripe, white text |
| route IM / SC | #a85a00 | #b05f00 | same |
| route IV | #6f2f96 | #8a47b3 | same |

No gradients, no shadows, no tinted panels. Every text/background pair is 4.5:1 or more in both themes (checked by `testeIdentidade`).

## Typography

- **Barlow** (400, 500, 600, 700) for text; **Barlow Semi Condensed** (600, 700; family name "Barlow SC" in the CSS) for titles, labels, buttons and numbers. Both under the SIL Open Font License 1.1, embedded in the file as a subset of the characters the app uses (about 90 KB). System fonts are the fallback, including for the few glyphs Barlow lacks (α β κ ₂ ₄ → ☀ ★ ☆ ☾ ✓).
- Monospace only inside the prescription/chart text area. Never use a monospace face for doses: it opens a gap after the decimal comma ("7, 4").
- Calculated dose: the number is 64px on desktop and 56px on the phone, in its own element (`.num`); the unit (`.un`) and a trailing parenthesis without digits (`.ob`, as in "5 gotas (dose máxima)") are about half that size. A range ("7,4 – 11,1 mL", "2,6 a 5,1 mL/h") stays whole in the large part. Any other value ("31 mg (2,2 mg/kg)", "22,5 mg, a 45 mL/h", free text) is not split: one size for the whole value, smaller the longer it is (`.t1` 44px, `.t2` 30px, `.t3` 22px on desktop; in the secondary lines `.t2` 19px and `.t3` 17px), so that **every digit of a value has the same size** and no quantity looks less important than another by accident. An empty dose box is hidden. Drug name 30px on desktop.
- Labels in capitals with letter-spacing (.07 to .1em). **A dose, a unit or a mixed-case abbreviation never changes case**: a card label goes to capitals only when everything outside its parenthesis is made of plain words, and the parenthesis always stays as written ("FAIXA (0,05–1 mcg/kg/min)", "COM INDUTOR (carbamazepina), SEM VALPROATO"); a label with a quantity, a unit, a symbol or an abbreviation ("Se 4/4 h", "Dose em mg", "Inibidor do fator Xa", "ClCr < 30 mL/min") stays whole as written (`.kq`). A short capitalised word counts as plain only if it is in a closed list (so "Mg", "Na", "Hb" never become "MG", "NA", "HB"); a digit counts only as an ordinal ("1ª SEMANA"). Buttons are in capitals only when they are fixed interface text; a button that carries clinical text (shortcut with a drug or score name, quick text in the chart) stays as written. `testeIdentidade` keeps a closed list of the CSS rules allowed to use `text-transform` and scans every card and screen.

## Shape

Radius 0 to 3px. Borders 1.5px `--ink` on buttons and fields, 1px `--line` on dividers. Solid buttons are ink with `--on-ink` text. Tags are small solid rectangles (2px radius).

## Interaction

- Hover: rows and outline buttons go to `--card-2`; solid buttons dim slightly. Focus: 2.5px `--accent` outline. Selected row: `--accent-soft` background with the accent bar on the left.
- After "+ Conduta" the button reads "Adicionado à conduta ✓".
- Transitions of 100–160ms on colour, border and press. No decorative animation.

## Brand mark

A rectangle in ink with "D/C" cut out (D, slash, C). In the top bar it is 40×26px; the site icon is the square version (`icone.svg`, `icone-180.png`).

## Project requirements

Plain HTML/CSS/vanilla JS in one file, no dependencies, no network request (fonts embedded as base64). Must work opened as a local file and in older browsers (ES2015; no flex `gap`, no `:has`). No dose or clinical text may change with a visual change: `testeIdentidade` compares the text of every card with and without the visual split.
