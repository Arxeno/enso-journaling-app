# Ensō — PRD for a zen journaling app

Dec 21, 2026 · @Raisyam Burhani

## Overview

Ensō is a local-first mobile journal that opens straight to a blank page and exports any span of days, from one day to all time, as a single Markdown file an AI can read. Nothing leaves the phone unless the owner exports it.

The name comes from the ensō, the circle of Zen calligraphy drawn in one brushstroke: imperfect, unhurried, complete. That is the product promise. Open, breathe, write, close.

The first user is the builder: someone who already talks to AI assistants daily and wants them to help spot patterns across weeks and months of writing. This PRD is draft v0.1 for a personal app, sideloaded as an APK onto the owner’s Android phone; no store release is planned.

## Problem, goals and non-goals

Most journal apps either keep entries in a cloud account and a closed format, or bury the page under streaks, badges and feeds. Getting a month of writing into an AI today means copying entries one by one.

**Goals**

1. Start writing in under 2 seconds: the app opens on today’s page with the keyboard up.
2. Keep every entry on the device by default, with no account and no network calls.
3. Export any date range to one AI-ready `.md` file in 3 taps or fewer.
4. Feel calm: no streak counters, no red dots, no notifications unless the owner turns one on.

**Non-goals for the MVP**

- Cloud sync, accounts or multi-device editing.
- Built-in AI analysis. The owner brings their own assistant; Ensō prepares the file.
- Social sharing, public profiles or community prompts.
- Photos, audio and rich-text toolbars. Text and light Markdown only.

## Target user and jobs to be done

The primary user is a technical, AI-literate person who writes a few lines most days and wants honest reflection on long stretches of it. Secondary users are privacy-minded journalers who distrust cloud apps.

| When I… | I want to… | So that… |
| --- | --- | --- |
| wind down at night | write a few lines with no setup | my head is clear before sleep |
| feel a thought arrive mid-day | capture one line in seconds | it is not lost by evening |
| finish a week or a month | send those entries to my AI in one file | it can name patterns in mood, energy and worry |
| wonder how I have changed | read the same week from last year | I can see growth I would otherwise miss |
| worry about privacy | know nothing left my phone | I can write what is actually true |

## Design principles and zen visual language

Every screen holds one thing, and the page itself is the interface. Five ideas from Japanese aesthetics set the rules.

- **Ma (間), space.** Empty space is a feature. One action per screen, generous margins, no dividers where whitespace will do.
- **Kanso (簡素), simplicity.** Remove before adding. Any new control must replace an old one or earn its place.
- **Wabi-sabi, imperfection.** No word-count goals, no streak guilt. A one-line day is a complete day.
- **Shizen (自然), natural motion.** Things fade and settle like ink; nothing bounces, pops or shakes.
- **Seijaku (静寂), stillness.** No badges, banners or red dots. The app never asks for attention it was not given.

| Element | Specification |
| --- | --- |
| Light theme “Washi” | Paper `#F4F1EA`, ink `#2B2A27`, stone text `#6F6A61`, moss accent `#5E6B4E` (all meet WCAG AA on paper) |
| Dark theme “Sumi” | Charcoal `#1A1917`, rice text `#E6E1D6`, stone text `#9C968B`, moss accent `#9DAE88` |
| Seal colour | Vermilion `#B5432F`, used in one place only: the small hanko stamp when an export is made |
| Writing type | Serif, 19 pt, line height 1.65 (Newsreader or Literata, bundled, open licence) |
| Interface type | Sans, 13–15 pt, letter-spaced labels in lowercase (Inter, bundled) |
| Icons | Thin 1.25 pt strokes, never filled; at most three visible at once |
| Motion | Fades and ink-settle transitions of 300–600 ms with ease-out; respects the OS reduce-motion setting |
| Haptics and sound | One soft haptic when an entry closes (on by default); an optional wooden-block tap (off by default) |
| Copy tone | Short, lowercase, second person, never cheerful-pushy: “begin when ready.” “nothing here yet. that’s fine.” |

**Signature details**

- **The closing circle.** Tapping done draws a single ensō brushstroke around a dot in 0.8 s, then the page fades. It is the app’s only celebration.
- **Ink that dries.** The last few words typed sit a shade darker and settle to normal ink over 3 seconds, so the page feels alive without moving.
- **Chrome that leaves.** Three seconds into typing, every control fades away. Touching the top edge brings them back.
- **Microseasons.** A small grey line above today’s date names one of the 72 traditional Japanese microseasons, such as “north wind blows the leaves from the trees.” It changes about every five days and sets the accent tint.
- **A year of stones.** The calendar shows each written day as a pebble whose size follows word count. Gaps are just empty sand, never a broken chain.
- **Begin with a breath.** An optional setting shows one slow expanding circle (4 s in, 6 s out) before the page appears; any tap skips it.

## Key user flows

Four flows cover the whole product; each fits in under five steps.

**First launch (about 20 seconds, no account)**

1. An ensō draws itself once (1.2 s), then the line “a quiet place to write.”
2. Three swipeable cards: everything stays on this phone · export any days as Markdown for your AI · lock it with your face or fingerprint (one toggle).
3. Pick Washi, Sumi or follow the system, or skip.
4. Land on today’s empty page with the cursor blinking. No permission prompts appear unless the lock was turned on.

**Daily writing**

1. Tap the icon, unlock if the lock is on, and today’s page is already open with the keyboard up.
2. Type. Controls fade after 3 seconds; autosave runs on every pause.
3. Optionally tap the small circle to set the day’s weather (mood) and type `#tags` inline.
4. Tap done, or simply leave. The closing circle draws and the entry rests.
5. Reopening within 30 minutes continues the same entry; later, a new entry starts under its own time stamp.

**Looking back**

1. Tap the journal glyph to see entries grouped by day, newest first.
2. Pinch out to the year of stones; tap any stone to open that day.
3. Read in rendered Markdown; tap the text to edit it.

**Export to AI**

1. Tap the export glyph.
2. Choose a range chip: today, last 7 days, last 30 days, this month, custom, or all time.
3. Check the preview: date span, entry count, word count and an approximate token count, with toggles for mood, tags and an AI prompt header.
4. Tap export .md. The seal stamps, then the share sheet opens for the Claude or ChatGPT app, Files, Drive or copy.

A preset range reaches the share sheet in three taps from the export screen.

## Functional requirements

The MVP is 17 requirements: writing, mood, the timeline, deletion safety, the full export path, the lock and basic settings. Everything else waits for v1.1 or later.

| ID | Area | Requirement | Priority |
| --- | --- | --- | --- |
| W1 | Writing | Opens on today’s page with the keyboard up and the cursor ready | P0 · MVP |
| W2 | Writing | Autosaves on every pause (500 ms debounce); there is no save button | P0 · MVP |
| W3 | Writing | Holds many entries per day, each with its own time stamp | P0 · MVP |
| W4 | Writing | Light Markdown typed inline (headings, lists, bold, italic); no formatting toolbar | P0 · MVP |
| W5 | Writing | Focus mode: controls fade after 3 s of typing | P0 · MVP |
| W6 | Writing | Day boundary: a new day starts at midnight by default; late writers can move it later | P0 · MVP |
| W7 | Writing | One optional daily prompt, shown small and dismissable | P1 · v1.1 |
| M1 | Reflection | Mood as five weathers: clear, light cloud, overcast, rain, storm (stored as 5 to 1) | P0 · MVP |
| M2 | Reflection | Inline `#tags` with autocomplete from past tags | P1 · v1.1 |
| B1 | Browse | Timeline of entries grouped by day, newest first | P0 · MVP |
| B2 | Browse | Year of stones calendar view | P1 · v1.1 |
| B3 | Browse | Full-text search on the device | P1 · v1.1 |
| B4 | Browse | “This day in past years” resurfacing, opt-in | P2 · Later |
| B5 | Browse | Fallen leaves: deleted entries are kept 30 days, then removed for good | P0 · MVP |
| E1 | Export | Range presets: today, 7 days, 30 days, this month, custom, all time | P0 · MVP |
| E2 | Export | One `.md` file in the format defined in the next section | P0 · MVP |
| E3 | Export | Hands the file to the OS share sheet, or copies the text to the clipboard | P0 · MVP |
| E4 | Export | Optional AI prompt header from four templates or custom text | P0 · MVP |
| E5 | Export | Live preview of entry, word and approximate token counts | P0 · MVP |
| E6 | Export | Filters by tag and by mood | P1 · v1.1 |
| E7 | Export | Splits very large exports into one file per month | P1 · v1.1 |
| E8 | Export | Redaction list: chosen names are swapped for stand-ins in the export only | P2 · Later |
| E9 | Export | Saved presets such as “weekly review” | P2 · Later |
| S1 | Privacy | App lock with fingerprint, face unlock or PIN; locks after 1 minute in the background (adjustable) | P0 · MVP |
| S2 | Privacy | Hides page content in the app switcher | P0 · MVP |
| S3 | Privacy | Encrypts the database with SQLCipher, key held in Android Keystore | P1 · v1.1 |
| S4 | Privacy | Encrypted Ensō archive for backup and restore | P1 · v1.1 |
| R1 | Rhythm | One gentle daily reminder at a chosen time, off by default | P1 · v1.1 |
| A1 | Settings | Theme (Washi, Sumi, system), text size, haptics and sound | P0 · MVP |
| I1 | Import | Imports `.md` files or a Day One JSON export | P2 · Later |

## Markdown export for AI

An export is one UTF-8 `.md` file: a small metadata header, an optional instruction to the AI, then every entry in the range, oldest first, grouped by day. Oldest first lets an AI read the period as a story.

**Range picker**

- Preset chips: today, last 7 days, last 30 days, this month, custom, all time.
- Custom opens a two-tap calendar: tap the first day, tap the last day.
- The preview updates live: date span, entries, words, and approximate tokens (words × 1.35, shown with ≈).
- Above about 100,000 tokens a quiet note suggests a shorter range or, from v1.1, one file per month.

**File rules**

| Rule | Behaviour |
| --- | --- |
| File name | `enso_2026-12-15_to_2026-12-21.md`; a single day is `enso_2026-12-21.md`; all time is `enso_all-time_<first>_to_<last>.md` |
| Order | Days oldest to newest; entries within a day by time |
| Day heading | `## Mon, 15 Dec 2026` (level 2) |
| Entry heading | `### 07:12` plus mood and tags on the same line when included |
| Owner’s own headings | Shifted to level 4 or lower so the day and entry structure stays intact |
| Empty days | Left out by default; a toggle lists them as “no entry” |
| Deleted entries | Never exported, including those in fallen leaves |
| Text | Exported exactly as written; only headings are shifted |

Photos, once they arrive in a later release, are embedded in their entry as base64 data URIs, so an export stays one self-contained file.

**Prompt header templates**

- **Reflect:** themes, shifts in mood or energy, and three questions to sit with.
- **Patterns:** what tends to come before good and bad days.
- **Gentle coach:** one small, concrete suggestion for the coming week.
- **None:** entries only, for when the owner writes their own prompt in the AI app.

**Sample export**

```markdown
---
app: Ensō 1.0
exported_at: 2026-12-21T21:45:00+07:00
range: 2026-12-15 to 2026-12-21
timezone: Asia/Jakarta
entries: 3
words: 412
mood_scale: 5 clear, 4 light cloud, 3 overcast, 2 rain, 1 storm
---

# Journal · 15–21 Dec 2026

> **To the AI reading this:** these are my private journal entries for one week.
> Name the themes that recur, any shift in my mood or energy, and anything I
> seem to circle without saying directly. Quote my own words when you point
> something out. End with three gentle questions for me to sit with.

## Mon, 15 Dec 2026

### 07:12 · mood: light cloud (4/5) · #work #sleep

Woke before the alarm. Long list today, but the first hour felt clear.

## Thu, 18 Dec 2026

### 22:40 · mood: rain (2/5) · #work

The client call ran over again. I said yes to something I don't want.

#### What I'd do differently

- Ask for a day to think before agreeing.

## Sun, 21 Dec 2026

### 21:05 · mood: clear (5/5)

Slow morning, long walk, no screen until noon.
```

## Local-first storage, privacy and backup

The journal lives in one SQLite database inside the app’s private storage, and the MVP makes no network calls at all. On Android it ships without the internet permission, so the promise can be checked rather than trusted.

- **No account, no telemetry.** No analytics or crash-reporting SDKs. Fonts and sounds are bundled, never fetched.
- **Encryption at rest.** MVP relies on Android’s file-based encryption. v1.1 adds SQLCipher with a 256-bit key kept in Android Keystore.
- **App lock.** Fingerprint, face unlock, or a 6-digit PIN fallback. The lock engages after 1 minute in the background by default.
- **Exports are plain text by design.** The first export shows a one-time note: this file leaves Ensō unencrypted and is readable by whatever app receives it.
- **Backup.** Ensō switches off Android’s own Google backup (allowBackup is false), so the journal never leaves the phone that way. v1.1 adds an Ensō archive: a password-encrypted `.enso` file to save anywhere and restore on a new phone.
- **Deletion.** Deleted entries rest in fallen leaves for 30 days. Emptying it, or deleting all data from settings, asks for confirmation and cannot be undone.

## Screens and information architecture

There is no tab bar: today’s page is home, and three small glyphs at its foot open everything else.

*Diagram: Every screen sits within two taps of the writing page (screen map · 1 home, 3 sections, 12 screens)*

The glyphs fade while typing and return with a touch at the top edge. No screen sits more than two taps from the page.

## Non-functional requirements

Calm depends on speed: the page must be ready before the thought fades, and nothing may ever be lost.

| Area | Requirement |
| --- | --- |
| Launch | Under 1 s from tap to a typeable page on a mid-range Android phone from 2022 |
| Typing | No dropped frames while typing in an entry of 10,000 words |
| Saving | Text is on disk within 1 s of the last keystroke and survives the app being killed |
| Export | 1,000 entries become a file in under 2 s |
| Offline | Every feature works with the phone in flight mode |
| Size | Ten years of daily writing (about 4,000 entries) stays under 50 MB |
| Accessibility | Dynamic type, screen-reader labels, WCAG AA contrast in both themes, reduce-motion honoured |
| Platforms | Android 10 and later, phones first; no iOS build is planned |
| Language | English interface; entries in any language, emoji and script, UTF-8 throughout |

## Recommended tech stack and data model

React Native with Expo and TypeScript keeps iteration fast and leaves an iPhone build open for later, and SQLite keeps every date-range query fast and local. For an Android-only app, Kotlin with Jetpack Compose and Room is the native alternative: smaller APK, no JavaScript bridge.

| Layer | Choice | Reason |
| --- | --- | --- |
| App | React Native + Expo, TypeScript | Fast iteration; EAS or a local Gradle build produces the APK |
| Storage | `expo-sqlite` in WAL mode, FTS5 for search | Local, crash-safe, quick range queries |
| Schema | Drizzle ORM | Typed tables and versioned migrations |
| Lock and keys | `expo-local-authentication`, `expo-secure-store` | Biometrics plus secure key storage |
| Export | `expo-file-system`, `expo-sharing` | Writes the `.md` and opens the share sheet |
| Motion | `react-native-reanimated`, `react-native-svg` | The ensō stroke, ink settling, fades |
| Editor | Plain multiline text input; Markdown rendered only in read view | Lowest typing latency, fewest bugs |

```sql
CREATE TABLE entries (
  id          TEXT PRIMARY KEY,      -- UUID v7, sortable by time
  day         TEXT NOT NULL,         -- 'YYYY-MM-DD' after the day-boundary rule
  created_at  TEXT NOT NULL,         -- ISO 8601 with offset
  updated_at  TEXT NOT NULL,
  body        TEXT NOT NULL,         -- light Markdown, exactly as typed
  mood        INTEGER,               -- 1 storm … 5 clear, NULL if unset
  word_count  INTEGER NOT NULL DEFAULT 0,
  deleted_at  TEXT                   -- set when moved to fallen leaves
);
CREATE INDEX entries_day ON entries(day);

CREATE TABLE tags       (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE entry_tags (entry_id TEXT REFERENCES entries(id), tag_id INTEGER REFERENCES tags(id),
                         PRIMARY KEY (entry_id, tag_id));
CREATE VIRTUAL TABLE entries_fts USING fts5(body, content='entries');
CREATE TABLE settings   (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

Storing `day` apart from `created_at` keeps the day boundary setting and time-zone travel from ever moving an entry to the wrong date in an export.

## Success metrics

With no telemetry, success is measured by the owner’s own use and by on-device numbers that are never shown in the main interface.

| Metric | Target | How it is measured |
| --- | --- | --- |
| Tap to first keystroke | Under 2 s, every time | Manual stopwatch tests on two phones per release |
| Writing days | 4 or more days a week over the first 8 weeks | Local count, visible only in a hidden stats screen |
| Export-to-AI loop | At least one export a week | Local export log (date and range only) |
| Data loss | Zero entries lost | Kill-the-app and low-battery tests each release; owner reports |
| Calm | Owner rates the app 4 of 5 or higher for “feels quiet” after 30 days | Self-review note in the journal itself |

Ensō stays a personal tool, so there are no store ratings or retention dashboards to track.

## Release plan

The MVP ships the whole write-and-export loop; v1.1 starts only after the MVP survives a month of daily use. Calendar dates stay open until the build starts.

*Diagram: The MVP ships the whole write-and-export loop (release plan · 3 phases, 2 gates)*

Items under Later are ideas to test against real use, not commitments.

## Risks and decisions

The biggest risk of local-only is loss: if the phone goes, the journal goes with it unless a backup exists.

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Phone lost, reset or app uninstalled | Years of writing gone | Encrypted Ensō archive in v1.1; an opt-in monthly “make a copy” reminder |
| Exports sent to third-party AI services | Private text stored on someone else’s servers | One-time notice on first export; redaction list in a later release |
| All-time export too large for an AI’s context window | The AI skips or truncates entries | Token estimate in the preview; split by month in v1.1 |
| Minimal interface hides features | Owner never finds search or the year view | Three onboarding cards; long-press on any glyph names it |
| Text input lag in long entries | Typing feels heavy, the opposite of calm | Plain text input, no live rendering; test with 10,000-word entries |
| Photos embedded as base64 in exports | Files grow about a third larger than the images, and a few photos can crowd the text out of an AI’s context | Downscale before encoding; count photo weight in the token preview; a toggle to leave photos out |

**Decisions**

- Should photos come later, and would they export as links beside the `.md` or inside a zip? Answer: They become base64
- Day boundary default: midnight or 04:00? Answer: midnight
- Mood as five weathers, or a plain 1–5 number? Answer: weathers
- Personal sideload only, or publish to the App Store and Play Store? Answer: Personal sideload only
- Is the name Ensō available in both stores and free of trademark conflicts? Answer: Wont publish it. Only for Personal needs.
- Should OS backup be included by default, or excluded for maximum privacy? Answer: no OS or Drive backup; the .enso archive is the only backup
