# Feature flags

Feature flags customize which parts of the interface are available. The
distributor configuration is [`lib/feature_flags.js`](../lib/feature_flags.js):

```javascript
window.ezraFeatureFlags = {
  ezraTaggingSystem: false
};
```

Set `ezraTaggingSystem` to `true` to restore the normal interface. Reload the app after
editing the file. The distributed default is `true`. The file is JavaScript and
must be trusted; all flag names must contain ASCII letters, digits or
hyphens, beginning with a lowercase letter, and all values must be booleans. A missing
or invalid configuration stops startup with an error.

The file is loaded separately from the frontend bundle. Distributors can
change it before packaging. In an unpacked, writable desktop installation it
can also be edited in place. Some packages put application files in read-only
or archived resources; edit the source before building those packages instead.
Cordova builds copy `lib/` as a web asset: edit the file before packaging and
rebuild the mobile app to distribute the changed configuration.

## Feature classes

Startup adds `feature-<name>` to the document's `<html>` element for each
enabled flag and removes it for each disabled flag. CSS can use selectors such
as `html:not(.feature-ezraTaggingSystem) .tagging-option` to hide feature-specific
content. A future flag needs a configuration entry and corresponding UI rules.

Tool-panel definitions can specify `featureClass: 'feature-ezraTaggingSystem'`; the
registry checks the root class before rendering and observes later changes.
Feature availability combines with the separately persisted
`disabledToolPanels` setting and temporary contextual state. Disabling a
feature does not erase the user's panel settings or destroy panel instances.
See the [tool-panel guide](tool-panel-design.md) for panel details.

The current release has no feature-management UI and does not persist runtime
class changes. Toggling a class directly can be used to exercise runtime
behavior, but the configuration is reapplied at the next startup.

## Tagging and notes

Disabling tagging hides its panels, selection controls, options, verse tags and
related actions. It does not delete tags or notes. Existing tagged-verse views
keep their Bible verses. Verse and book notes remain available, with separate
tag and note preferences for indicators, text scaling and typefaces. Existing
shared settings are copied to the new settings when the latter are absent.

Feature flags only control the interface; they are not access controls and do
not prevent access to data or backend functionality.
