# Publishing Ezra Bible App on Flathub

This is a maintainer checklist, not a submission. Flathub normally builds and
publishes the app from a packaging repository. Do not upload the `.flatpak`
bundles produced by `build.sh` or commit them to the submission.

1. **Coordinate with upstream.** Check whether Ezra Bible App already has a
   Flathub listing, and agree on who will maintain it. Confirm the app ID before
   submitting. The local build uses `net.ezrabibleapp.electron`; using it for an
   official listing requires coordination with whoever controls
   `ezrabibleapp.net`. Renaming a published app requires resubmission.
2. **Prepare the packaging.** Write a top-level Flatpak Builder manifest named
   after the agreed app ID. Target a tagged upstream release and use the runtime
   version required by Flathub at submission time. Declare versioned sources
   for the app, npm dependencies, SWORD, and Electron build inputs, with
   checksums for archives. Flathub fetches sources before the build and disables
   network access during it. The local Docker script downloads dependencies
   during its build, so it is not a Flathub manifest. Check Flathub's source-build
   rules before reusing a prebuilt Electron binary; ask reviewers about any
   exception rather than assuming one.
3. **Validate the package.** Include a desktop entry, icon, and valid AppStream
   metadata matching the app ID. Minimize sandbox permissions and explain why
   each is needed. Build with `org.flatpak.Builder` and lint both the manifest
   and the resulting repository using `flatpak-builder-lint`. Flathub builds
   `x86_64` and `aarch64` by default. Test both: launch Ezra, download and open a
   SWORD module, and confirm a note survives closing and reopening the app.
   The local native smoke tests do not replace these desktop checks.
4. **Open the submission manually.** Fork [`flathub/flathub`](https://github.com/flathub/flathub)
   with all branches included. Create a topic branch from `new-pr`, add the
   packaging files, and open a GitHub pull request against **`new-pr`**, not
   `master`. Keep the submission template and address reviewer feedback in the
   same PR.
5. **Verify and maintain the listing.** After approval, accept the GitHub
   invitation to the new Flathub app repository. In the Flathub Developer Portal,
   select the app and follow **Verification**. For a domain-based ID, an
   authorized maintainer can publish the verification token using the HTTPS
   token file or DNS TXT record shown in the portal. Submit future release
   updates to the app's Flathub repository, not to `new-pr`.

**AI policy:** Flathub does not allow AI-generated or AI-assisted manifests, or
AI-authored or automated submission PRs and review interactions. If any
AI-generated material from this repository is included in the app or its
Flathub packaging, disclose the affected parts and approximate extent. This
checklist is a reference for maintainers, not text to copy into the submission.

Official references: [Submission](https://docs.flathub.org/docs/for-app-authors/submission),
[Requirements and AI policy](https://docs.flathub.org/docs/for-app-authors/requirements),
[Verification](https://docs.flathub.org/docs/for-app-authors/verification), and
[Maintenance](https://docs.flathub.org/docs/for-app-authors/maintenance).
