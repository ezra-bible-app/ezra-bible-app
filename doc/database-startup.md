# Database startup

The database model factory loads model definitions on first access. It defines
the requested model's dependency closure before associating the models, so
cyclic associations can be resolved synchronously. The dependency map also
includes incoming associations that add attributes to a model. Accessing a model
can therefore load several related models. `sequelize.models` contains the models
loaded so far, rather than all models immediately after factory creation.

When adding a model or changing an association, update the static loader and
dependency map in `app/backend/database/models/index.js` and the model list in
`app/backend/database/models/__tests__/lazy_models.spec.js`.

Umzug continues to discover migrations and compare them with `SequelizeMeta`
on each initialization, including after a cloud download or backup restore. The
migration runner performs this check once per initialization and closes its
own connection afterwards. No application-version marker is used to skip
migrations.

SQLite connections use `synchronous=NORMAL` and `temp_store=MEMORY`. NORMAL can
reduce durability after power loss compared with the previous SQLite default.
WAL is not enabled: cloud synchronization transfers the main database file
while connections may be open, without an explicit WAL checkpoint protocol.

## Timing diagnostics

Set `EZRA_DB_STARTUP_PROFILING=1` in the Node.js environment to emit
`DB_STARTUP` timing lines. These include Sequelize loading and construction,
migration discovery and execution, model loading and association, and total
database initialization. Model-loading time may be shifted to a later feature
access. Timings are disabled by default.

For a debuggable Android build, a marker file in the app's private files
directory enables the same diagnostics for nodejs-mobile. With the device
connected and the debug build installed:

```sh
adb shell run-as net.ezrabibleapp.cordova touch files/ezra-db-startup-profile
adb logcat -s NODEJS-MOBILE:I | grep DB_STARTUP
```

Restart the app to measure startup. Remove the marker when finished:

```sh
adb shell run-as net.ezrabibleapp.cordova rm files/ezra-db-startup-profile
```

The marker is honored only by debug Cordova builds. Compare repeated launches
with the same database, settings, build configuration, and cloud-sync state;
process restarts do not necessarily clear operating-system filesystem caches.
