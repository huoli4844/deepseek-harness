---
kind: upgrade-guide
description: "The YuanShu base branch removes ten business plugin packages, the personal page management settings section and the personal files tab."
---

# YuanShu base branch business plugins

English | [中文](guide.zh.md)

## Change

The `yuanshu-dev-base` branch removes project management, work records, engineering calendar, procurement, material, quality, finance and human center plugin packages, together with the Shaoshi and Hangyu task plugins. Web and Desktop launch compositions omit them. YuanShu settings remove the personal page management section. Document Center removes the personal files and work methods tabs and defaults to the personal drive. Saved work methods requests no longer open that page.

## Migration

1. For these business pages, use the corresponding tenant or domain branch.
2. Restart Desktop to remove these bundles and their dependencies from the Desktop profile automatically. For a custom Web profile, remove their `@deepseek-ai/dsh-yuanshu-*` names from `dsh.profile.bundles` and `dependencies` in the profile's `package.json`, together with explicit plugin entries in `cordis.patch.yml`.
3. Confirm the removed menus, personal page management settings section, personal files tab and work methods tab are absent. Document Center opens the personal drive.
