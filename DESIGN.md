Welcome to the Design documentation of Ezra Bible App!

<a href='#file-structure'>File structure</a> | <a href='#layout'>App layout</a> | <a href='#db-schema'>Database schema</a>

## Architecture overview

Ezra Bible App mostly uses plain, vanilla JavaScript in combination with some additional technology like jQuery, jQuery UI, Sequelize and the Pug template engine (see [here](https://github.com/ezra-bible-app/ezra-bible-app/blob/master/TECH.md) for a complete list of technologies). For performance reasons, it does not use a web framework like React or Angular. Nevertheless, the architecture is designed in a modular way and should make it easy for new developers.

### Backend vs. Frontend

The high-level architecture of Ezra Bible App is separated into two parts - backend and frontend. The backend contains all functionality that deals with persistence:

* Interaction with node-sword-interface (SWORD)
* Database access (SQLite)
* Application settings

Backend and frontend each run in separate processes:
* On Electron the backend is contained in the Electron main process, while the frontend is running in the Electron renderer process (BrowserWindow).
* On Cordova the backend is contained in the nodejs process (via [nodejs-mobile](https://code.janeasystems.com/nodejs-mobile)), while the frontend is simply the Android Webview.

Communication between the processes happens via IPC. The code that encapsulates this communication can be found in `app/backend/ipc` and `app/frontend/ipc`.

### Controllers

Controllers are classes that manage one or several (graphical) components and usually also interact with the Ezra Bible App backend (which gives access to the database, settings, etc.), e.g. the `TagsController` and `NotesController`.

The most notable Controller is the `AppController`, which is responsible for initializing all other controllers and components.

### Components

Components are classes that usually represent one specific "graphical component" of the UI, e.g. the options menu or the book selection menu.

### Events

To decouple different parts of the frontend it is strongly recommended to emit events that other components or controllers can react to if they are subscribed.
This [Pub/Sub pattern](https://en.wikipedia.org/wiki/Publish–subscribe_pattern) is implemented in `eventController`. All events must be documented in `app/frontend/event_types.js` to help with code completions inside the IDE.

### Sequelize Models

Sequelize (an object-oriented wrapper) is used to manage the interface to the (SQLite) database. Each database table is represented by one model. Besides the standard Sequelize API that is attached to every model, you find various custom querying functions in the models.

### node-sword-interface

To access SWORD modules, Ezra Bible App uses the [node-sword-interface](https://github.com/ezra-bible-app/node-sword-interface) library. This library is implemented in C++ and offers a simple, flat, facade style interface that wraps calls to the SWORD library.

### The big picture

<div class="mermaid">
erDiagram
    frontend                  }|--|{    backend                   : communicate-via-IPC
    frontend                  }|--|{    Startup                   : contains
    Startup                   }|--||    HTML-Component            : loads
    Startup                   }|--|{    AppController             : initializes
    AppController             }|--||    Component-or-Controller   : initializes
    HTML-Component            }|--||    DOM                       : is-part-of
    Component-or-Controller   }|--|{    HTML-Component            : modifies
    Component-or-Controller   }|--|{    JS-Event                  : handles
    Component-or-Controller   }|--|{    Application-Event         : handles
    backend                   }|--|{    IpcNsiHandler             : contains
    backend                   }|--|{    IpcSettingsHandler        : contains
    backend                   }|--|{    IpcDbHandler              : contains
    IpcNsiHandler             ||--|{    node-sword-interface      : uses
    node-sword-interface      ||--||    SWORD-Engine              : wraps
    IpcSettingsHandler        }|--||    conf                      : uses
    conf                      ||--||    Settings-JSON-File        : manages
    IpcDbHandler              }|--|{    Sequelize-Model           : uses
    Sequelize-Model           ||--||    SQLite-DB-Table           : maps
</div>

<a name='file-structure'></a>

## File structure

On the top-level these are the most relevant files and directories.

### main.js

Standard node.js / Electron start script. This is not changed very often.

### index.html

Basic html template loaded initially on startup. Additional content is dynamically added to the DOM by `ezra_init.js`.

### app/frontend/ezra_init.js

This is the entry script for initializing the user interface. This file is referenced in the `index.html` file. The code in `ezra_init.js` is only used for startup.

### app

This directory contains the JavaScript source code of Ezra Bible App. It contains the following parts:

* `frontend/components`: Graphical components of the UI, e.g. `BookSelectionMenu`, `NavigationPane`, `OptionsMenu`, etc.
* `frontend/controllers`: Controllers are classes that "bring live" into the UI and respond to user actions. All Controllers are named `<Name>Controller` and the file name is `<name>_controller.js`.
* `frontend/helpers`: Helper classes that make various tasks more easy, but usually don't interact with the UI directly.
* `frontend/ipc`: IPC interface classes that allow interaction with the backend IPC Handlers.
* `frontend/platform`: Platform-specific classes. (Currently only used for Cordova)
* `frontend/ui_models`: Model classes for objects in the user interface. May be instantiated multiple times if there are multiple instances of a certain object in the UI.
* `frontend/event_types.js`: Contains a list of application related events that are fired via `frontend/event_controller.js`.
* `backend/database`: Database related source code (models, migrations).
* `backend/ipc`: IPC handlers that give the frontend access to backend functionality.
* `templates`: [pug](https://pugjs.org/) templates

### css

Here you find CSS stylesheets.

### html

This directory contains static HTML files (e.g. for the book selection menu, the display options menu, etc.). These files are loaded dynamically into the DOM by `ezra_init.js`.

### locales

Here you find [i18next](https://www.i18next.com/) locale files (JSON format).

Note that for adding a new locale you must also add an entry in the whitelist in `app/helpers/i18n_helper.js` (line 42).


<a name='layout'></a>
## App layout

![Grid Layout](https://raw.githubusercontent.com/ezra-bible-app/ezra-bible-app/master/images/grid_layout.png)

The main application layout in `index.html` is based on [CSS grid](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_Grid_Layout).

- `<div id="app-container">` serves as the main grid container and defines template areas.
- |--- `<main class="content">` serves as the main tab container with Bible text, search results or verse list content in each tab.
- |--- `<aside id="tool-panel">` is a container for quick reference info such as tag list and Strong's dictionary.
- |--- `<footer id="detail-panel">` is a container for detailed information regarding selected verse (interlinear view) or clicked Cross reference link.

Please note, that each tab in `<main class="content">` has a subgrid for layout in that particular tab.
Tool panel in portrait mode will be displayed on the bottom of the screen.

### AppContext

`app/frontend/app_context.js` exports a factory providing application-facing
selection and module operations. It is not currently instantiated by startup
or used by an existing component. Call it only after IPC and controllers are
available; do not call its operations before the application is ready:

```javascript
const createAppContext = require('./app_context.js');
const context = createAppContext({
  getTabController: () => app_controller.tab_controller,
  getVerseSelection: () => app_controller.verse_selection,
  nsi: ipcNsi
});
```

The example assumes it is in `app/frontend`. Some existing helpers used by
the context still require the application's global IPC, localization and
controller objects, so the passed `nsi` must be the current `ipcNsi` client.

#### Selection

- `await context.selection.getSnapshot()` returns `null` if there is no
  current tab. Otherwise it returns `{ tabIndex, sourceTranslationId, verses,
  label }`. An empty selection has an empty `verses` array and a `null` label.
- Each ordered verse record has `kind` (`verse`, `book-note`, or `unknown`),
  `book`, `referenceId`, `absoluteVerseNumber`, `chapter`, `verseNumber`, and
  `referenceText`. Missing or unparseable fields are `null`; selection order
  and duplicates are retained. The localized `label` is obtained from the
  existing selection component and may also be `undefined` if it returns no
  label. Records contain values, not live DOM elements.
- The snapshot retries if selection, tab, translation or relevant events change
  during its asynchronous work. It rejects after three unsuccessful attempts,
  rather than returning a mixture of states.
- `context.selection.onChange(callback)` returns an idempotent unsubscribe
  function. Notifications mean that the caller should request a new snapshot;
  they may be repeated for one operation. They cover selection, tab,
  translation and locale events. Synchronous callback exceptions and rejected
  callback promises are logged. The caller owns the subscription and must
  unsubscribe when finished.

#### Modules

- `await context.modules.listInstalled(type)` takes `BIBLE`, `DICT`, or
  `COMMENTARY` and returns an ordered array of `{ name, description }`.
  These are existing IPC filters, not the SWORD module type strings; the
  dictionary category can include maps and images. Invalid filters reject.
- `await context.modules.getPresentation(moduleId)` returns
  `{ isRightToLeft, referenceSeparator }`. Existing SWORD and localization
  helpers determine these values, including their existing fallback behavior.
- `await context.modules.getMappedBibleVerse(sourceId, targetId, reference)`
  accepts a `verse` reference from a snapshot. It returns `{ chapter,
  verseNumber, content }`, or `null` when the target verse is absent or has
  empty content. `content` is SWORD-rendered HTML, not plain text or
  independently sanitized HTML. Invalid input and detectable IPC/mapping
  errors reject. Existing helper fallbacks, including versification detection,
  remain unchanged.

The context does not provide panel rendering, activation, clipboard,
non-Bible content retrieval or module installation. Its returned data and
events do not replace the existing application APIs.


<a name='db-schema'></a>

## Database schema

<div class="mermaid">
erDiagram
    BibleBook                 ||--o{    VerseReference      : has
    Note                      o|--||    VerseReference      : has
    VerseReference            ||--|{    VerseTag            : has
    Tag                       ||--o{    VerseTag            : has
    Tag                       }o--o{    TagGroup            : has
</div>

<script src="https://unpkg.com/mermaid@8.8.3/dist/mermaid.min.js"></script>