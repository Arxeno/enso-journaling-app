# enso (local module)

Three small things React Native can't do, in plain Kotlin with no further libraries:

- `DryingInk`: "ink that dries" on the writing page. It only colours; it never changes the text.
- `Reminder`: the daily reminder, with Android's own alarms. The usual library for this
  brings Google's Firebase messaging along, and Ensō holds no network code.
- `WoodTap`: the wooden-block sound, `res/raw/wood_tap.wav`, made by `scripts/make-wood-tap.mjs`.

Tests: `npm run test:native` (needs `android/`, made by `npx expo prebuild`).
