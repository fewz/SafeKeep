# Crash reports by email

**Status:** Released in 0.2.1. Built 2026-12-10 (approved by the user the same day, with the native dialog). Lint clean, web tests and build pass, 20 new JVM tests pass, `assembleDebug` succeeds. Not yet tried on a phone.

## Goal

When PhotoFlow crashes, the next time it opens it asks the user whether to send a crash report to the developer. If they agree, their mail app opens with the report already written. Nothing leaves the phone unless the user presses Send in their own mail app. No crash service and no server of our own.

## What the user can do when it is done

1. The app crashes: it closes, as Android always does. Nothing is shown at that moment.
2. The user opens PhotoFlow again. A dialog says:
   - Title: **PhotoFlow closed unexpectedly**
   - Text: **Send a crash report to the developer? Your mail app opens with the report, so you can read it before sending. It contains no photos, file names or Nextcloud details.**
   - Buttons: **Send report** and **Not now**
3. **Send report** opens the mail app (Gmail, etc.) with:
   - To: the developer address
   - Subject: `PhotoFlow 0.2.0 crash report`
   - Body: the report as plain text, which the user can read and edit before sending
4. If the phone has no mail app, Android's share sheet opens instead, so the report can be sent another way (Telegram, WhatsApp, copy text…).
5. Either button clears the saved report, so the dialog shows once per crash.
   - If the app crashed several times before it was opened again, the dialog shows once, and the report says how many crashes there were.

## Approach

- **Catch the crash in an `Application` class, not in `MainActivity`.**
  - New `PhotoFlowApp` (`android:name` in the manifest) installs `Thread.setDefaultUncaughtExceptionHandler` in `onCreate`.
  - Why: an `Application` starts for every launch of the app, including when WorkManager wakes the app to upload in the background with no screen open. A handler in `MainActivity` would miss crashes on those launches.
  - The handler writes the report, then **calls the previous handler**, so Android still ends the app normally and Play Console still records the crash.
  - Writing must be quick and must never throw: a plain synchronous file write inside `try/catch`, and no database.
- **Save the report as a file in the app's private storage**: `filesDir/crash/last-crash.txt`, plus a crash counter.
  - Why `filesDir` and not the cache folder: Android can clear the cache at any time, for example when storage is low.
  - Only the newest report is kept: one file, overwritten each time. It can't grow without limit.
- **Show the dialog natively, as an Android `AlertDialog` in `MainActivity`**, not as an Angular sheet. It is shown after `super.onCreate`, once the screen is up.
  - Why: if the crash is in app startup (database, a plugin, the WebView), the Angular app may never load, so a dialog written in Angular would never appear. A native dialog still works when the web side is broken.
  - Why it is acceptable visually: the dialog is short, rare and system-like. Deletion already uses Android's own confirmation. It uses the app's Material theme, with the blue `--pf-keep` colour on the buttons.
  - Cost: no Angular code, no plugin, no TS wrapper. The browser has no native crashes, so it has nothing to show.
- **Send with `Intent.ACTION_SENDTO`** and a `mailto:` address, putting the subject and body in `EXTRA_SUBJECT` / `EXTRA_TEXT`.
  - Why text in the body and not an attachment: the user can see and edit exactly what is sent. Attachments would need a FileProvider entry and are easy to overlook.
  - If no app can handle `mailto:`, use `ACTION_SEND` (`text/plain`) through the share sheet instead.
- **The developer address lives in one place:** a string resource `crash_report_email` in `res/values/strings.xml`.
  - It is not a secret: it ships inside the APK anyway.
  - A separate address is recommended, because anyone who unpacks the APK can read it.

## What the report contains

```
PhotoFlow crash report
App: 0.2.0 (200)  debug|release
Android: 14 (API 34)
Device: Google Pixel 7
Time: 2026-12-10 17:42 (+07:00)
Thread: WM.task-2
Crashes since last report: 1

java.lang.IllegalStateException: ...
    at app.photoflow.upload.UploadWorker.doWork(UploadWorker.kt:88)
    ...
Caused by: ...
```

- Included: app version, build type, Android version, phone model, time, thread name, the full stack trace including every "Caused by", and the crash count.
- Not included in this version: logcat or app logs.
  - Why: logs contain file names, server addresses and paths, and cleaning them reliably is much harder than cleaning one stack trace. The stack trace is usually enough to find the bug.
  - This can be added later if reports turn out to be too thin.
- The body is capped at about 30 KB, keeping the top of the trace and each "Caused by" heading. Some mail apps refuse very long `EXTRA_TEXT`.

### Cleaning (always applied to exception messages)

Exception messages can contain user data: OkHttp puts the host in errors, and MediaStore errors contain URIs. A `CrashReportScrubber` replaces:

| Found | Becomes |
|---|---|
| `http(s)://host[:port]/path?query` | `https://[server]/[path]` |
| `user:password@` in a URL | removed |
| IPv4 / IPv6 address | `[ip]` |
| `content://…` URI | `content://[uri]` |
| `/storage/…`, `/sdcard/…`, `/data/…` paths | `[path]` |
| Media file names (`*.jpg`, `*.heic`, `*.mp4`…) | `[file].jpg` |
| E-mail addresses | `[email]` |
| `Authorization`, `Bearer …`, `password=…`, `token=…` | `[redacted]` |

- Class and method names and line numbers in the `at …` lines are kept, because those are what locate the bug.
- This follows the existing rule: never send passwords, app passwords, Authorization headers or URLs with credentials. It goes further and also removes the server address and file names, as the dialog promises.

## Parts and how they connect

- **`PhotoFlowApp.kt`** (new, `app.photoflow`): installs the handler; registered in `AndroidManifest.xml` `<application android:name=".PhotoFlowApp">`.
- **`crash/CrashReporter.kt`** (new):
  - `install(context)`
  - `record(thread, throwable)`, which writes the file and increments the counter
  - `pending(context): String?`
  - `clear(context)`
- **`crash/CrashReport.kt`** (new): builds the report text from the device info and the throwable. A pure function, so it can be tested on the JVM.
- **`crash/CrashReportScrubber.kt`** (new): the cleaning rules above. Pure, so it can be tested.
- **`MainActivity.java`**: after `super.onCreate`, if `CrashReporter.pending()` returns a report, show the `AlertDialog`. Send → mail intent (share sheet if there is no mail app), then clear. Not now → clear.
  - The dialog is not cancelable by tapping outside it, so the user always makes a choice.
  - The plugin registration order stays as it is.
- **`res/values/strings.xml`**: the dialog copy, the subject, and `crash_report_email`.
- **Docs:** `Plan.MD` status row; a short "Crash reports" line in `CLAUDE.md` under Architecture; the feature in `RELEASE.md` at the next release.

No TypeScript, database or migration changes. The Kotlin `UploadDatabase` is not touched.

## Design needed?

**No.**
- It is a native Android dialog with two buttons; the copy is in this plan.
- No new screen, icon or token on the design canvas.
- If you would prefer the dialog to look like the app's own sheets (Angular `pf-*` sheet), that needs a designer spec, and the crash check has to move to a plugin. The cost is that a crash during startup would then never be reported.

## Steps

1. [engineer] `CrashReport` + `CrashReportScrubber` + JVM unit tests.
2. [engineer] `CrashReporter` (file + counter) and `PhotoFlowApp`; manifest.
3. [engineer] Dialog and intents in `MainActivity`; strings.
4. [engineer] Docs: `Plan.MD` status row, `CLAUDE.md` architecture line.
5. [manager] Verify:
   - read the diff
   - `npm run lint`, `npm test`, `npm run build`
   - `npx cap sync android`
   - `cd android; .\gradlew.bat assembleDebug` and `.\gradlew.bat testDebugUnitTest`, with Node from `.tools\` first on `PATH`

## Tests to add

- `CrashReportScrubberTest` (JVM):
  - Each row of the cleaning table.
  - A real-looking OkHttp message (`Failed to connect to cloud.example.com/192.168.1.5:443`) becomes `[server]` / `[ip]`.
  - `at app.photoflow…(UploadWorker.kt:88)` lines are unchanged. `UploadWorker.kt` must not be treated as a media file name.
- `CrashReportTest` (JVM):
  - The "Caused by" chain is included.
  - The body is capped at the limit and keeps the first lines.
  - The header has the version and crash count.
- `CrashReporterTest` (JVM, temp folder):
  - `record` twice → one file, count 2.
  - `clear` removes both the file and the counter.
  - `pending` is null when nothing was saved.
- Not tried on the phone (agents can't use it). Manual check for you:
  - Install the debug APK and open the app.
  - Run `adb shell am crash app.photoflow` to force a crash, then reopen the app. The dialog should appear.
  - Send report → Gmail opens with the report.
  - Reopen the app → no dialog.

## Out of scope

- JavaScript errors that leave a screen broken without crashing the app (an Angular `ErrorHandler`). Possible next step.
- ANRs (app not responding), WebView renderer crashes, and crashes in native C/C++ libraries (SQLCipher, sql.js has none on Android).
- Exceptions thrown inside `UploadWorker.doWork`: WorkManager catches these and marks the job failed. They are not crashes, and the upload queue already shows them.
- Logcat or app logs in the report.
- Sending automatically, or any crash service (Sentry, Crashlytics).
- A "never ask again" option or a Settings switch. Asking every time is the privacy-friendly default.

## Open questions

1. ~~Which email address~~ Decided: `crash_report_email` in `strings.xml` is set to the address the user gave.
2. ~~Native dialog vs. Angular sheet~~ Decided: native dialog.
3. Should the report include the **name of the screen** the user was on? It needs a small hook from Angular to native. Not planned for now.
