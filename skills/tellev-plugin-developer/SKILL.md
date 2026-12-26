---
name: tellev-plugin-developer
description: 为 Tellev 2.0.0 创建、修改、验证和打包可安装的 .tvplugin 插件。适用于聊天按钮、消息处理、独立 WebView 页面、QuickJS 服务、插件间通信和替换聊天或提示词等功能。也适用于诊断清单、权限、连接、安装及升级问题。
---

# 开发 Tellev 插件

交付能在用户手机上安装的插件和可继续修改的源码。普通插件开发只需要 Node.js 22 或更高版本。本目录自带工具、模板、类型和接口说明，无需 Android 工程、联网或安装 npm 依赖。

## 从用户的目标选择入口

先确定用户要在哪里看到什么结果。已有插件直接在原工程上改，保留原 ID、用户数据格式和未提交的修改。新建时按最小可用功能选择模板。

| 用户想要的结果 | 模板 | 先读 |
| --- | --- | --- |
| 在输入框插入文字，给消息加菜单，监听事件 | `basic` | [界面入口](references/ui.md)、[事件和管线](references/events.md) |
| 给其他插件提供能力，接管提示词、模型、聊天引擎 | `service` | [服务列表](references/services.md)、[业务参数](references/modules.md) |
| 打开单独页面、仪表盘或社交应用 | `app` | [QuickJS 与页面接口](references/api.md)、[页面和入口](references/ui.md) |

若用户只要聊天按钮，无需附加独立网页。若要接管系统页面，先查 [宿主接口](references/host-api.md) 和 [共享数据类型](references/data-types.md)，优先复用已有数据。涉及角色脚本或模板时查 [酒馆兼容范围](references/compatibility.md)。

## 在用户工作区创建

以下命令从完整 SDK 仓库根目录运行。若本 Skill 单独安装，将命令里的 `skills/tellev-plugin-developer` 换成当前 `SKILL.md` 所在目录的绝对路径。带空格的路径要加引号。源文件和产物写在用户工作区，不要直接修改 Skill 模板。

```sh
node skills/tellev-plugin-developer/scripts/create-plugin.mjs myname.cue "插入旁白" --template basic
```

默认写入 `plugins/myname.cue/`。用 `--out` 指定其他新目录，已有目录不会被覆盖。示例 ID、名称和行为应换成用户的实际需求。模板是起点，交付前去掉无关的示范功能、描述和权限。

## 实现行为

- 对照 [清单说明](references/manifest.md) 和 [JSON Schema](references/manifest.schema.json)。固定唯一的第三方 ID，升级时递增 `version`。只声明实际支持的最低宿主版本。入口用包内相对路径。
- 核对 [机器可读服务目录](references/service-catalog.generated.json) 和 [类型定义](references/tellev-plugin-sdk.d.ts)。优先调用已有服务。自定义名称用自己的命名空间，调用方与提供方约定参数和返回值。`host.*` 只能调用。
- `main.js` 在 QuickJS 运行，使用 `module.exports.activate(ctx)` 注册处理器。不要依赖 Node.js、DOM 或外部 npm 包。页面在隔离 WebView 运行，通过 `window.tellev` 与宿主通信。显示用户内容用 `textContent`。见 [生命周期](references/architecture.md)。
- 按 [权限列表](references/permissions.md) 声明必要权限。按钮插入草稿可以只用 `ui.register`。联网、读取聊天、发消息和替换服务另有授权要求。未授权或撤权时提示所需权限，保留其他操作。不要索取或打包 API 密钥。
- 注册逻辑放在启用阶段，执行时判断权限和当前会话。跨会话数据用对应会话的存储。同一事件避免重复处理。保存文本与仅显示文本应分别验证。

## 校验、打包、交付

在终端实际运行校验和打包，修正错误后再交付。输出文件放在插件源码目录之外。

```sh
node skills/tellev-plugin-developer/scripts/validate-plugin.mjs plugins/myname.cue --json
node skills/tellev-plugin-developer/scripts/package-plugin.mjs plugins/myname.cue dist/myname.cue-1.0.0.tvplugin
```

1. 查看最终包的文件列表，根目录应有 `manifest.json`，声明的入口都在包内。不要包含私人数据、凭据、调试日志或其他插件的包。
2. 对新行为做最小测试。能使用隔离的 Tellev 测试环境时，检查入口、关键操作、关闭重开，以及授权和撤权后的结果。若只做了离线检查，明确说明尚未在 App 中验证。
3. 给用户源码目录、实际的 `.tvplugin` 文件、权限用途和简明试用步骤。安装路径为「扩展 → 插件中心 → 安装插件包」。替换服务时还需在「权限」授权，在「连接」选择提供者，并说明如何切回。
4. 用户要求上架时说明 [插件市场](https://tellev.tellev.click/plugins/) 的流程。开发和打包本身不代表用户授权公开上传。
