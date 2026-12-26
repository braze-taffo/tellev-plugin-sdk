# Tellev 插件开发工具包

**把你想要的功能告诉 Agent，用 JavaScript 做成一个能装进 Tellev 的插件。**

[开发 Skill](skills/tellev-plugin-developer/SKILL.md) · [插件示例](examples/plugins/) · [接口手册](docs/plugin-architecture/PLUGIN-SDK.md) · [插件市场](https://tellev.tellev.click/plugins/) · [Tellev 主仓库](https://github.com/braze-taffo/tellev)

这份工具包面向 Tellev 2.0.0。创建、校验和打包只需要 **Node.js 22 或更高版本**。下载后可以离线工作，无需配置 Android Studio、编译 APK 或执行 `npm install`。

## 把下面这段话发给 Agent

把最后一段换成你的需求。Agent 需要能读写文件并运行 Node.js。

```text
请使用 https://github.com/braze-taffo/tellev-plugin-sdk 为我开发一个 Tellev 插件。
如果当前目录已有这个工具包，直接使用。否则克隆到单独的目录。
先读 AGENTS.md 和 skills/tellev-plugin-developer/SKILL.md。

在独立目录实现需求，只申请实际需要的权限。运行工具包里的校验和打包命令，
交付插件源码和能直接安装的 .tvplugin 文件，告诉我在哪里打开、如何试用。
说明哪些功能已实际测试。不要替我上传到市场。

我想做一个「场景提示」按钮。点一下，从我写的几句天气和环境描写中随机挑选一句，
插入聊天输入框的光标处。保留原来的草稿，由我决定是否发送。无需读取聊天记录。
```

如果你的 Agent 支持本地 Skill，也可以只复制 [tellev-plugin-developer](skills/tellev-plugin-developer/) **整个文件夹**到它的技能目录。里面包含清单规范、类型定义、模板、工具和接口参考。只复制 `SKILL.md` 会缺少这些文件。

## 自己做第一个插件

下载 [工具包 ZIP](https://github.com/braze-taffo/tellev-plugin-sdk/archive/refs/heads/main.zip) 并解压，或用 Git 克隆仓库。

```sh
git clone https://github.com/braze-taffo/tellev-plugin-sdk.git
cd tellev-plugin-sdk
```

在仓库根目录运行以下命令。第一条会生成一个能往聊天输入框插入旁白的插件，只申请显示按钮的权限。

```sh
npm run create -- myname.cue "插入旁白" --template basic
npm run validate -- plugins/myname.cue --json
npm run pack -- plugins/myname.cue dist/myname.cue-1.0.0.tvplugin
```

1. 打开 `plugins/myname.cue/main.js`，把 `insertText` 改成自己常用的句子。按钮文字在 `manifest.json` 的 `uiContributions` 里。
2. 修改后重新校验、打包，把 `dist/myname.cue-1.0.0.tvplugin` 传到手机。
3. 打开「扩展 → 插件中心 → 安装插件包」，选择这个文件。打开一段对话，点「插入旁白」，确认文字进入草稿且没有自动发送。

用自己的名字替换 `myname`，例如 `lin.story-cue`。要把源码放到别处，可在创建时加 `--out 目录`。创建命令会保留同名的已有目录。默认的 `plugins/` 和 `dist/` 不纳入本仓库的 Git 记录，请另行保存自己的源码。

## 应该选哪种模板？

| 模板 | 生成后可以做什么 | 适合改成 |
| --- | --- | --- |
| [basic](skills/tellev-plugin-developer/templates/basic-plugin/) | 在聊天输入框旁添加一个按钮 | 常用动作、骰子、消息菜单 |
| [service](skills/tellev-plugin-developer/templates/service-plugin/) | 按会话读写好感度，跨级时发出事件 | 任务进度、背包、可供其他插件调用的服务 |
| [app](skills/tellev-plugin-developer/templates/app-plugin/) | 在独立页面计数，关闭再打开仍能接着计数 | 笔记、角色面板、多页社交应用 |

把创建命令里的 `basic` 换成 `service` 或 `app`，再指定一个新的插件 ID。服务模板没有独立页面，其他插件可以按服务名调用它。页面模板安装后，在「插件中心」找到它并点「打开页面」。

想更换现有功能，可以从 [视觉小说聊天界面](examples/plugins/community-vn-chat-ui/)、[提示词引擎](examples/plugins/community-dramatic-prompt/) 或 [独立社交应用](examples/plugins/community-mini-social/) 开始。若要接管某项服务，按需授予替换权限，并在「插件中心 → 连接」里选中它。换回原提供者即可恢复原有入口。

## 从哪里查接口？

| 想了解的内容 | 对应文件 |
| --- | --- |
| 插件 ID、版本、权限、入口 | [清单规范](skills/tellev-plugin-developer/references/manifest.md) · [JSON Schema](plugin-sdk/schemas/manifest.schema.json) · [权限表](skills/tellev-plugin-developer/references/permissions.md) |
| 后台脚本与页面通信 | [JavaScript 接口](skills/tellev-plugin-developer/references/api.md) · [TypeScript 类型](plugin-sdk/tellev-plugin-sdk.d.ts) |
| 对接聊天、创作、微信和共用数据 | [服务目录](skills/tellev-plugin-developer/references/services.md) · [业务参数](skills/tellev-plugin-developer/references/modules.md) · [宿主接口](docs/plugin-architecture/HOST-API.md) |
| 增加按钮、参与消息处理 | [11 个界面插槽](skills/tellev-plugin-developer/references/ui.md) · [21 个事件与 9 个处理阶段](skills/tellev-plugin-developer/references/events.md) |
| 参考现成实现 | [13 个插件示例](examples/plugins/) · [6 个模块示例](examples/modules/) · [内置服务对应表](docs/plugin-architecture/MODULE-MAPPING.md) |

开发时，`main.js` 运行在 QuickJS 中，独立页面运行在 Android WebView 中。Node.js 用来创建、检查和打包工程。校验器不会执行你提供的脚本，页面、权限和服务连接仍要在 Tellev 里试用。

## 分享到插件市场

在 [插件市场](https://tellev.tellev.click/plugins/) 登录，点「发布插件」，上传 `.tvplugin` 或 ZIP 文件，可以另外选择封面。发布前核对作者、用途和申请的权限。不要把密钥、私人聊天或用户数据打进安装包。

- 包内根目录放 `manifest.json`，文件名大小写与清单一致。插件包最大 8 MiB，解压后最多 500 项、32 MiB。
- 更新时保留插件 ID，用原账号上传更高版本。同 ID 的本地安装和市场安装来源不同，市场不会直接覆盖本地包。测试时可以为本地样例使用单独的 ID。

## 维护工具包

`npm test` 离线检查公开接口快照、类型和文档、示例、打包，以及单独复制 Skill 后的完整开发流程。可选的类型检查命令在 [contract.types.ts](plugin-sdk/tools/contract.types.ts) 首行。

服务目录来自 [Tellev 2.0.0 的公开接口声明](https://github.com/braze-taffo/tellev/blob/d692d79d5c96d5253c29f8b8a6c443702fbdce4b/app/src/main/java/app/tellev/core/plugin/PluginModels.kt)。本仓库仅保存其中的公开字符串常量，供离线检查使用。普通插件开发无需更新这份快照。

维护者同步新接口时，可从新版 `PluginModels.kt` 提取常量，核对类型和说明后更新 Skill 副本。

```sh
node plugin-sdk/tools/generate-service-catalog.mjs --from /path/to/PluginModels.kt
npm run sync-skill
npm test
```

源码、示例、工具和 Skill 从 [Tellev 主仓库](https://github.com/braze-taffo/tellev/tree/d692d79d5c96d5253c29f8b8a6c443702fbdce4b) 提取，保留相关提交的作者记录。原仓库继续保留这些内容。

**许可证**　[GNU Affero General Public License v3.0](LICENSE)（AGPL-3.0）。
