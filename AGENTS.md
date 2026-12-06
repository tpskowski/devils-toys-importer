# Building a campaign bundle

- Turn the supplied PDFs, notes, or media into playable material under `campaigns/<slug>/`. Keep source files and scratch work outside that bundle directory.
- Use the [bundle manual](MANUAL.md) for supported folders, fields, and examples. Use exact bundle paths for references. Keep the campaign ID stable across revisions.
- Use a system repository or room export for system-specific fields. If the system is unspecified, use `"system": "*"` and omit system-specific content.
- Run `node tools/check.mjs campaigns/<slug>`, fix errors, review notes, then run `node tools/build.mjs campaigns/<slug>`. Pass `--system <system-repo>` to both when available.
- When a local instance is provided for testing, import the ZIP into the designated test room and verify representative content. Use the built-in Codex browser for local previews. If it fails, report the failure without switching browsers.
- For local delivery, import into the requested room. For remote delivery, give the GM the `.devilcampaign.zip` path printed by the builder. Report which checks or imports succeeded.
