# Tool panel design and developer guide

Tool panels provide secondary views alongside the current Bible text, such as
tag assignment, commentary, word study, and translation comparison. A panel
consists of its markup, button metadata, and a frontend component or controller.
The [tool panel registry](../app/frontend/components/tool_panel/tool_panel_registry.js)
brings these pieces together; adding a panel does not require editing an HTML
file.

## Architecture

The registry assembles the panels during startup:

```mermaid
flowchart LR
  Definitions["Panel definitions<br/>markup, button metadata,<br/>stylesheet and initializer"]
  List["Ordered registration list<br/>tool_panels.js"]
  Startup["Frontend startup<br/>and AppController"]
  Registry["Tool panel registry<br/>(singleton)"]
  Buttons["Buttons inside<br/>panel-buttons"]
  Sections["Panel sections inside<br/>#tool-panel"]
  Styles["Panel stylesheets"]
  Instances["Panel component<br/>instances"]

  Definitions -->|"imported by"| List
  List -->|"registers definitions"| Registry
  Startup -->|"loads configuration, renders<br/>and initializes panels"| Registry
  Registry -->|"creates"| Buttons
  Registry -->|"renders markup"| Sections
  Registry -->|"loads"| Styles
  Registry -->|"calls initializers<br/>and stores results"| Instances
```

At runtime, the generated buttons and initialized components work together:

```mermaid
flowchart LR
  User["User"] -->|"clicks"| Buttons["panel-buttons"]
  Buttons -->|"shows or hides"| Sections["Panel sections<br/>in #tool-panel"]
  Buttons -->|"publishes panel-switch events"| Events["Event controller"]
  Events -->|"notifies subscribers"| Components["Panel components"]
  Components -->|"updates content"| Sections
  Components -->|"requests data and services"| IPC["Frontend IPC clients"]
  IPC --> Backend["Backend services<br/>SWORD, database, settings"]
```

These diagrams show relationships, not the exact order of every startup call.
The registry also uses settings IPC to persist panel availability, while
`panel-buttons` persists the active selection.

The [registration list](../app/frontend/components/tool_panel/tool_panels.js)
imports each panel definition in a fixed order and registers it with the
singleton registry. Definitions live with their corresponding components, for
example [translation comparison](../app/frontend/components/tool_panel/translation_comparison.js).
The registry creates the button and section markup, loads panel stylesheets,
initializes components, and stores their instances. It does not itself
implement panel behavior.

The word study definition returns a `WordStudyPanel`, which owns and exposes
its `wordStudyEventHandler`. Code needing handler operations can obtain it
through `registry.getInstance('word-study-panel').wordStudyEventHandler`; code
working with panel content can use the returned panel directly. The handler
and panel live together in the word-study panel directory.

[`panel-buttons`](../app/frontend/components/tool_panel/panel_buttons.js)
manages selection, button states, and panel-switch events. Sections are
displayed inside `#tool-panel`; [tool_panel.css](../css/tool_panel.css) supplies
shared layout and visibility rules. The surrounding app uses different layouts
for desktop and mobile, including a bottom tool area in portrait layout.
Panel components run in the frontend. Access to SWORD, database, and settings
services belongs behind the existing frontend IPC clients rather than direct
backend access.

## Getting information and responding to changes

Panel components commonly use these frontend interfaces:

| Interface | Typical use |
| --- | --- |
| [`eventController`](../app/frontend/controllers/event_controller.js) | Subscribe to app changes, such as verse selection, the active tab, locale changes, and panel switches. Import it with `require()` and use `subscribe(event, callback)` or `subscribeMultiple(events, callback)`. The callback receives the event payload. Events notify subscribers of changes; they are not a substitute for querying current state. Available events are documented in [`event_types.js`](../app/frontend/event_types.js). |
| [`ipcNsi`](../app/frontend/ipc/ipc_nsi.js) | Access SWORD modules and their content, such as installed commentaries, dictionary keys, and entries. For example, `await ipcNsi.getAllLocalModules('COMMENTARY')` lists installed commentary modules. |
| [`ipcSettings`](../app/frontend/ipc/ipc_settings.js) | Read and persist application or panel preferences. For example, `await ipcSettings.get('selectedDictionary', null)` reads the saved dictionary, and `await ipcSettings.set('selectedDictionary', value)` updates it. |
| [`ipcGeneral`](../app/frontend/ipc/ipc_general.js) | Use general backend services and application information, such as `await ipcGeneral.getAppVersion()` or localized book names with `getBookNames(...)`. |
| Localization | Use `i18n` attributes in static markup and `i18n.t('key')` for dynamic text. The [i18n controller](../app/frontend/controllers/i18n_controller.js) provides `getLocale()`; subscribe to `on-locale-changed` when dynamic content must be refreshed after a language change. |
| [`ipcDb`](../app/frontend/ipc/ipc_db.js) | Access application data stored in the database, such as `await ipcDb.getAllNoteFiles()`. |

The IPC clients and `i18n` are frontend globals initialized during
[startup](../app/frontend/startup.js); IPC calls shown above are asynchronous
and should be awaited. Prefer existing helpers and controllers where they
already provide the needed behavior. For an example combining events, SWORD
access, settings, and localization, see the
[commentary panel](../app/frontend/components/tool_panel/commentary_panel.js).
References to another verse in the same commentary select the corresponding
verse in a new tab using the current Bible translation, so the verse context
and commentary refresh together without changing the original tab. Other
scripture references retain their inline reference-box behavior.

## Dictionary verse context

On desktop, when an English dictionary is selected, the Dictionary panel shows the selected verse
references in its related-entries heading and suggests up to 20 entries in the
current dictionary. Consecutive selected verses are displayed as ranges using
the current translation's verse numbering. Entries that cite the selected verses are
ranked first, followed by matching entry titles. If neither is available, the
panel falls back to entries containing several words from the verse. These are
heuristic suggestions rather than a complete semantic search. Only Bible text
in the dictionary's language is used. If the primary translation does not
match, up to two installed matching-language Bibles are consulted for each
selected verse, preferring the secondary translation when it matches. If no
matching-language text is available, no search is performed. Language codes
must match, ignoring case. Related-entry searches are disabled for non-English
dictionaries and on mobile.
When no verse is selected, the related-entries section is hidden and the
dictionary panel reclaims its space.

The backend recognizes OSIS references and SWORD `scripRef` references,
including verse ranges. Reference matching uses the verse numbering displayed by
the current translation; dictionary citations are not converted between
versifications. Alternate Bible text is looked up using mapped verse references.
The search ignores headings, footnotes, cross-reference markers, and common English words.
Modules indexed by morphology codes may not have entries relevant to the
displayed words.

## Word Study dictionaries

When either Strong's dictionary is missing, Word Study help offers to install
the missing CrossWire dictionaries. When Vine's is missing, its Word Study
section offers to install it from Xiphos and automatically generates its index
one second after the installation dialog closes, allowing the module installation
to settle first. Failed index generation can be retried.
For Greek entries without a corresponding Vine's entry, its section remains
visible with a no-match message.
The
[quick installation controller](../app/frontend/controllers/quick_module_install_controller.js)
also accepts other lists of repository/module pairs. Its dialog shows equally
weighted total progress and non-successful per-module results, and allows cancellation. Before
starting, it displays the module assistant's internet-usage warning and requires
confirmation. After all requested modules install successfully, the dialog
closes automatically after four seconds; other outcomes remain visible.
Locked modules are not supported. An existing module from another or an unknown
repository is preserved because safe replacement cannot currently be guaranteed.
Successful installations publish the usual module-added events so panels can
refresh without restarting. The existing Bible installation assistant retains
its separate automatic Strong's installation behavior.

## Daily devotional panel

When `ezraDailyDevotional` is enabled, the panel opens on the local current
date and lets users select a module, browse by day or choose a date. It follows
midnight while displaying today, but preserves a date selected for browsing.
The selected module is remembered; the date is not. Missing entries display a
message rather than substituting another day's reading. Scripture references
use the current Bible translation; chapter references open the whole chapter.

The separate module assistant installs and removes SWORD dictionary modules
marked with `Category=Daily Devotional`; a `Feature=DailyDevotion` marker alone
is not used for classification. These modules
are excluded from the ordinary dictionary assistant and panel. The panel reads
entries using `MM.DD` keys.

## Adding a panel

### 1. Create a component and definition

Create a JavaScript module under
[`app/frontend/components/tool_panel/`](../app/frontend/components/tool_panel).
Keep the component, markup, and definition together. This minimal example
uses existing localization keys; replace them with keys appropriate to your
feature:

```javascript
// app/frontend/components/tool_panel/example_panel.js
const { html } = require('../../helpers/ezra_helper.js');
const eventController = require('../../controllers/event_controller.js');

const template = html`
<section id="example-panel" class="accordion-panel">
  <h3 class="ui-accordion-header ui-state-default ui-state-active">
    <a href="#" i18n="general.title"></a>
  </h3>
  <div id="example-panel-content" class="panel-content scrollable">
    <span i18n="general.loading"></span>
  </div>
</section>
`;

class ExamplePanel {
  constructor() {
    eventController.subscribe('on-example-panel-switched', isOpen => {
      if (isOpen) {
        this.refresh();
      }
    });
  }

  refresh() {
    // Update the panel from the current application state.
  }
}

ExamplePanel.panelDefinition = {
  id: 'example-panel',
  event: 'on-example-panel-switched',
  title: 'general.title',
  icon: 'fa fa-book',
  markup: template.innerHTML,
  stylesheet: 'css/example_panel.css',
  init() {
    return new ExamplePanel();
  }
};

module.exports = ExamplePanel;
```

The `html` helper returns a template element; the registry currently expects
its `innerHTML`, a string, as `markup`. The component can subscribe to other
application events through the [event controller](../app/frontend/controllers/event_controller.js).
Panel-specific switch events receive `true` when opened and `false` when
closed. Name new events consistently with the convention in
[`event_types.js`](../app/frontend/event_types.js), and add them to its
`PanelEvents` typedef for discoverability and editor support.

Panel markup is rendered before document localization. Use `i18n` attributes
for static text and titles, and use the app's i18n facilities for dynamic
text. For new strings, add English values to the English locale and matching
English placeholders to the other locale files; translations are maintained
separately. Do not put user-facing strings solely in the button metadata or
component code.

Add the stylesheet at the declared document-relative path, such as
`css/example_panel.css`. The registry adds its link; do not add one to
`index.html`. The path is relative to the app's document, not the JavaScript
module. Ensure the file is included as a web asset in both Electron and Cordova
packages. Existing panel stylesheets are in [`css/`](../css/); shared layout
and mobile styles remain in their existing files.

### 2. Register the definition

Add a static import to the ordered list in
[`tool_panels.js`](../app/frontend/components/tool_panel/tool_panels.js):

```javascript
require('./example_panel.js').panelDefinition,
```

Place it where its button should appear. Use an explicit `require`, rather
than dynamic file discovery, so the module is included in both desktop and
Cordova builds. Registration and markup generation replace any need to add a
button or section to `index.html` or an HTML fragment.

### 3. Check behavior

Run the app and check the new button, panel content, selection, and switching
events. Exercise desktop and mobile/portrait layouts, localization, and any
feature-specific interactions. Verify that a disabled panel does not open and
that other panels still work. Extend
[`features/010_tool_panel_registry.feature`](../features/010_tool_panel_registry.feature)
and its [steps](../features/steps/tool_panel_registry.js) when changing
registry behavior; run the focused feature through the project's WebdriverIO
configuration. Use an isolated test profile when running Electron tests: the
test setup clears its test user-data directory.

## Definition contract

Each registered definition is an object with these fields:

| Field | Requirement |
| --- | --- |
| `id` | Required unique ID. It starts with a lowercase letter and contains only lowercase letters, digits, or hyphens. The single root element in `markup` must have this ID. |
| `event` | Required nonempty event name published on panel open and close. Use a distinct name for each panel. |
| `title` | Required i18next key for the button tooltip. |
| `icon` | Required Font Awesome class string for the button icon. |
| `markup` | Required nonempty HTML string with exactly one root element matching `id`. |
| `stylesheet` | Optional nonempty stylesheet URL relative to the document, for example `css/example_panel.css`. |
| `stylesheetMedia` | Optional nonempty CSS media value when a stylesheet is provided; defaults to `screen`. Use `all` to include print. |
| `init(appController)` | Required synchronous or asynchronous function returning a non-null object instance. It receives the application controller. |
| `buttonId` | Optional nonempty, unique HTML ID for the button. |
| `defaultOpen` | Optional boolean. At most one registered panel may set it to `true`. |
| `hidden` | Optional boolean for a button initially hidden by a feature-specific condition. |
| `featureClass` | Optional root class of the form `feature-name`; the panel is available only while that class is present on `<html>`. |

Invalid or duplicate definitions are rejected during registration. Root
markup is validated during rendering. Initialization errors and invalid
return values are reported to the caller; a failed initializer can be retried.

## Startup and instance access

1. [Startup](../app/frontend/startup.js) loads persisted panel configuration
   and waits for registered stylesheets to load or fail before rendering the
   registered buttons and sections and loading `panel-buttons`. Links are inserted in
   registration order at the anchor before shared mobile and theme overrides.
   The same URL and media share one link. A failed load is logged with its
   path and panel IDs; startup continues. Stylesheets remain loaded when a
   panel is disabled.
2. The document is localized before application controllers and panel
   components are initialized.
3. [AppController](../app/frontend/controllers/app_controller.js) initializes
   existing panels with ordering dependencies at their established points.
   Startup initializes the tag panel after `AppController.init()`, then calls
   the registry's `initialize()` to initialize any remaining panels in
   registration order.
4. The registry stores the object returned by each successful `init` call.
   Components remain initialized for the application session.

New panels normally initialize in step 3's final registry pass. Avoid assuming
that another panel instance is already available in your constructor: explicit
early initialization is reserved for genuine startup dependencies. Initial
selection can occur before a new component subscribes to switch events, so
initialize required state from the app lifecycle or current state rather than
relying solely on receiving the first open event.

To access an initialized instance from another frontend module, use the
singleton registry and assign the instance before using it:

```javascript
// Example from a module in app/frontend/components/tool_panel/
const getToolPanel = id => require('./tool_panels.js').getInstance(id);

function refreshExample() {
  const examplePanel = getToolPanel('example-panel');
  examplePanel.refresh();
}
```

Adjust the relative `require` path for the caller. A lazy lookup at the point
of use avoids circular module dependencies and accessing an instance before
its initialization completes. `getInstance()` throws for an unknown or
not-yet-initialized panel. The registry stores the returned controller for
word study, whose view is owned by that controller.

## Selection and availability

Clicking a generated button selects its panel or closes the tool area if it is
already selected. The button component publishes the panel-specific switch
event and the generic `on-panel-switched` event. Selection is persisted as
`activeToolPanel`; an unavailable saved selection falls back to the first
available button. Mobile startup closes the tool area, and adding a tab in
mobile portrait layout closes an open panel.

Registry enablement is separate from selection, feature availability, and
temporary contextual button disabling. After configuration is loaded and the registry has rendered,
use its asynchronous API:

```javascript
const toolPanels = require('./tool_panels.js');
await toolPanels.setEnabled('example-panel', false);
const enabled = toolPanels.isEnabled('example-panel');
await toolPanels.setEnabled('example-panel', true);
```

Changes are serialized and saved as disabled IDs in `disabledToolPanels`.
Unknown saved IDs are retained, and newly registered panels are enabled by
default. `isEnabled()` also checks the panel's feature class, when specified.
Feature class changes are observed without changing the saved disabled IDs;
re-enabling a feature does not override a persistently disabled panel.
Disabling hides the button and prevents opening the panel. If it was
active, the first available panel is selected, or the tool area closes when
none remain. A request to open a registry-disabled panel displays a
notification. Failures are reported to the caller, with rollback attempted
when a button update fails.

**Disabling does not tear down the component or markup.** The instance remains
accessible through `getInstance()` and subscriptions remain active; panels
should therefore handle events appropriately while hidden. Feature-specific
`hidden` buttons and contextual `panel-buttons.disable()`/`enable()` states
are independent of persistent registry enablement. The note-files panel, for
example, also has its own feature-visibility setting.

When all panel buttons are hidden, the button strip collapses so it does not
reserve space in landscape or portrait layout. It reappears when a button
becomes visible. Contextually disabled buttons remain visible and therefore
keep the strip in place.

Feature flags and their distributor configuration are described in the
[feature-flag guide](feature-flags.md). They control UI visibility, not access
to backend functionality or stored data.

For panel-specific fullscreen controls, follow existing markup using
`panel-fullscreen-button`; the
[fullscreen controller](../app/frontend/controllers/fullscreen_controller.js)
handles the shared behavior. Test any panel-specific layout in both normal
and fullscreen modes rather than assuming all sections use the same content
structure.
