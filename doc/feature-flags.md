# Feature flags

Feature flags customize which parts of the interface are available. The
distributor configuration is [`feature_flags.js`](../feature_flags.js):

```javascript
window.featureFlags = {
  ezraTaggingSystem: false,
  ezraWordStudy: false,
  ezraNoteFiles: false,
  ezraDictionaryPanel: false,
  ezraDailyDevotional: false,
  ezraCommentaryPanel: false,
  ezraCompareTranslationPanel: true,
  ezraBibleSync: true,
  ezraCloudSync: true,
  ezraNoteTaking: true,
  ezraCustomRepositories: true
};
```

Set a flag to `false` to disable that feature, or `true` to enable it. The file is JavaScript and
must be trusted; all flag names must contain ASCII letters, digits or
hyphens, beginning with a lowercase letter, and all values must be booleans. A missing
or invalid configuration stops startup with an error.

The file is loaded separately from the frontend bundle. Distributors can
change it before packaging. In an unpacked, writable desktop installation it
can also be edited in place. Some packages put application files in read-only
or archived resources; edit the source before building those packages instead.
For Cordova builds, include `feature_flags.js` next to `index.html` in the
web assets. Edit the file before packaging and rebuild the mobile app to
distribute the changed configuration.

## Feature classes

At the start of `initApplication()`, `Startup.initFeatureFlags()` in
[`startup.js`](../app/frontend/startup.js) validates the configuration and
adds `feature-<name>` to the document's `<html>` element for each enabled flag,
removing it for each disabled flag. CSS can use selectors such
as `html:not(.feature-ezraTaggingSystem) .tagging-option` to hide feature-specific
content. These rules are in [`feature_flags.css`](../css/feature_flags.css).
A future flag needs a configuration entry and corresponding UI rules.

Some components also use a `featureObserver`: a `MutationObserver` watching the
`class` attribute of `<html>`. Unlike CSS visibility rules, these observers
handle runtime state changes, such as closing dialogs, cancelling pending word
information, or stopping BibleSync. For examples, see the
[tag selection menu](../app/frontend/components/tags/tag_selection_menu.js),
[word study controller](../app/frontend/controllers/word_study_controller.js),
and [BibleSync controller](../app/frontend/controllers/bible_sync_controller.js).
Each observer checks the relevant class when notified; it is not a shared
feature-management service.

Tool-panel definitions can specify `featureClass: 'feature-ezraTaggingSystem'`; the
registry checks the root class before rendering and its
[`featureObserver`](../app/frontend/components/tool_panel/tool_panel_registry.js)
updates panel availability when classes change.
Feature availability combines with the separately persisted
`disabledToolPanels` setting and temporary contextual state. Disabling a
feature does not erase the user's panel settings or destroy panel instances.
See the [tool-panel guide](tool-panel-design.md) for panel details.

Use **Toggle app features** in the options menu to enable or disable features.
Changes apply immediately and are saved as per-flag overrides in the app
settings. On startup, saved overrides take precedence over the distributor
configuration; flags without a saved override continue to use their configured
default. This allows distributor defaults for untouched flags to change without
overriding the user's selections.

From the Electron renderer's DevTools console, call
`window.toggleFeatureFlag('ezraWordStudy')` to invert a flag, or
`window.toggleFeatureFlag('ezraWordStudy', false)` to set it explicitly. This
updates `window.featureFlags` and the matching root class, so existing feature
observers respond immediately. It returns the new boolean state and throws an
error for an unknown flag or invalid state. Console changes are temporary; use
the options-menu dialog to persist selections.

## Tagging and notes

Disabling tagging hides its panels, selection controls, options, verse tags and
related actions. It does not delete tags or notes. Existing tagged-verse views
keep their Bible verses. Tag notes require both tagging and note taking;
tag and note preferences for
indicators, text scaling and typefaces remain independent. Existing shared
settings are copied to the new settings when the latter are absent.

## Word study

Disabling `ezraWordStudy` hides the word-study panel and its word-hover
information. Inline Strong's numbers and their display option remain available
independently. Re-enabling the flag restores the panel without deleting data.

## Note files

Disabling `ezraNoteFiles` hides the note-files management panel without deleting
note files or changing the active note file. When enabled, the panel remains
subject to the independent tool-panel availability settings. Enabling the
feature makes its button available without opening the panel. Verse and book
note-taking is controlled separately by `ezraNoteTaking`.

## Note taking

Disabling `ezraNoteTaking` hides verse, book and tag notes, their indicators,
editing and deletion actions, and related display and typeface options. Open
note editors save and close. Existing note content and settings are preserved.
Tagged-verse exports omit notes while note taking is disabled. Tag notes also
require `ezraTaggingSystem`; note-file management remains controlled by
`ezraNoteFiles`.

## Dictionary panel

Disabling `ezraDictionaryPanel` hides the dictionary panel and prevents
dictionary links from opening it. Installed dictionaries and the separate word
study panel are unaffected. Re-enabling the flag restores availability, subject
to the panel's existing settings.

## Daily devotionals

`ezraDailyDevotional` is disabled by default. Enabling it makes the Daily
Devotional tool panel and its separate module assistant available. Disabling it
hides the panel and assistant without uninstalling modules or deleting settings.
Panel availability is also subject to the independent tool-panel settings.

## Commentary panel

Disabling `ezraCommentaryPanel` hides the commentary panel, closes its settings
dialog, and prevents commentary links from opening the panel. Installed
commentaries and their settings are preserved.

## Compare translations panel

Disabling `ezraCompareTranslationPanel` hides the compare translations panel.
Installed translations and other translation display options are unaffected.
Re-enabling the flag restores availability, subject to the panel's settings.

## BibleSync

Disabling `ezraBibleSync` hides the BibleSync controls and stops an active
session. Its configuration is preserved. Re-enabling the feature makes the
controls available again; a session must be started by the user.

## Cloud sync

Disabling `ezraCloudSync` hides cloud-sync setup, cloud ZIP installation, and
cloud-sync status information. It also prevents automatic and requested cloud
database syncs while disabled. Existing provider credentials and sync settings
are preserved. Re-enabling the flag restores the feature using the saved
configuration.

## Custom repositories

Disabling `ezraCustomRepositories` hides the custom SWORD repository management
option and closes its dialog if it is open. Configured repositories and their
installed modules are preserved. This flag does not control the custom module
repository path configured separately in Cloud Sync.

Feature flags are not security controls. Most flags only affect interface
availability; `ezraCloudSync` also gates cloud synchronization in the backend
while disabled.
