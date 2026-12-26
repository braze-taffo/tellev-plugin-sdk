# Tellev plugin workspace

When the user asks to create or modify a plugin, read [the development Skill](skills/tellev-plugin-developer/SKILL.md) first. Use its local scripts, types, templates and protocol references. No Android checkout, credentials, package installation or network connection is needed to build a plugin.

- Keep the user's code in a separate project directory, by default `plugins/<id>/`. Keep an existing ID stable. Don't change the SDK or examples to make a plugin pass.
- Use the least permissions the feature needs. Explain when the user must enable a permission or choose a provider. Leave publishing, account changes and device installation to requests that authorize them.
- Validate, exercise the behavior and package to `dist/<id>-<version>.tvplugin`. Report the real file path and the checks performed. Separate offline checks from verification in Tellev.
- `plugins/` and `dist/` are ignored locally. Deliver both the project and its package to the user. Do not rely on a commit to include ignored files.

For SDK maintenance, edit the canonical declarations and CLI under `plugin-sdk/`. Run `npm run sync-skill` to refresh the portable copies and `npm test` to check them. Keep `skills/tellev-plugin-developer/` independently usable. The README explains how to refresh the public host contract.
