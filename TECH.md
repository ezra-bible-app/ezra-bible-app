# Ezra Bible App Technology

Ezra Bible App is a web-based Bible study app for desktop and tablet computers. On the desktop the application is based on [Electron](https://electronjs.org/). On Android tablets the application is based on [Cordova](https://cordova.apache.org/). It is programmed in JavaScript, uses [SQLite](https://www.sqlite.org) as its database and HTML with [jQuery UI](https://jqueryui.com/) for its frontend. Bible translation modules are managed using [node-sword-interface](https://github.com/ezra-project/node-sword-interface).

Furthermore, the following components are used (among others):
* [Sequelize](http://docs.sequelizejs.com) [ORM](https://en.wikipedia.org/wiki/Object-relational_mapping) for handling database access
* [Umzug](https://github.com/sequelize/umzug) Migration library for handling database schema upgrades
* [conf](https://github.com/sindresorhus/conf) for persisting configuration
* [Pug](https://pugjs.org) template engine for rendering verse list
* [jQuery Steps](http://www.jquery-steps.com) for the module assistant
* [CodeMirror](https://github.com/codemirror/CodeMirror) in-browser editor for note editing
* [Marked](https://github.com/markedjs/marked) Markdown parser/renderer for rendering markdown-based verse notes
* [Chart.js](https://www.chartjs.org) library for verse statistics charts (used for visualizing search results and statistics of tagged verse lists)
* [ISO-639-3](https://github.com/wooorm/iso-639-3) for turning bible translation language codes into readable language names
* [docxjs](https://github.com/dolanmiu/docx) for exporting tagged verse lists to Word documents
* [SpinKit](https://github.com/tobiasahlin/SpinKit) for CSS-animated loading spinners
* [I18next](https://www.i18next.com/) for internationalization
* [browserify](http://browserify.org/) for bundling the JavaScript code for the Cordova app
* [fontawesome](https://fontawesome.com/) for the icon set
* [fuse.js](https://fusejs.io) for fuzzy (approximate) search algorithm
* [async-mutex](https://github.com/DirtyHairy/async-mutex) for synchronizing some asynchronous operations
* [Hammer.JS](https://hammerjs.github.io) for detecting swipe gestures on mobile
* [iziToast](https://github.com/marcelodolza/iziToast) for notification popups
* [Dropbox SDK](https://github.com/dropbox/dropbox-sdk-js) for linking Ezra Bible App with Dropbox and synchronizing the database file
* [xmldom](https://github.com/xmldom/xmldom) for parsing the WebDAV (XML) responses of Nextcloud servers when synchronizing the database file and accessing the custom module repository

To test Ezra Bible App, the following frameworks are used:
* [Cucumber.js](https://github.com/cucumber/cucumber-js)
* [Chai](https://www.chaijs.com/)
* [WebdriverIO](https://webdriver.io) as the test runner for the end-to-end tests
* [WDIO Electron Service](https://webdriver.io/docs/wdio-electron-service) for launching and controlling the Electron app
* [Jest](https://jestjs.io)

To package Ezra Bible App, the following components are used:
* [electron-packager](https://github.com/electron/electron-packager)
* [windows-installer](https://github.com/electron/windows-installer)
* [electron-installer-debian](https://github.com/electron-userland/electron-installer-debian)
* [electron-installer-redhat](https://github.com/electron-userland/electron-installer-redhat)
* [electron-installer-dmg](https://github.com/electron-userland/electron-installer-dmg)
* [electron-osx-sign](https://github.com/electron/electron-osx-sign)

Code metrics of Ezra Bible App are available [here][metrics].

[metrics]: https://github.com/ezra-bible-app/ezra-bible-app/blob/master/LOC_METRICS.md
