# AI 论文语境智译（Zotero 插件）

面向具身智能、机器人学习等领域论文阅读。插件在 PDF 首次打开时后台提取并通读全文，生成论文级语境卡；之后选中文字并点击 **AI 智译**，即可结合全文语境、当前段落和统一术语表翻译。

## 当前功能

- 兼容本机 Zotero 9.0.6，安装清单明确覆盖 Zotero 9.x。
- 打开 PDF 后后台提取全文并建立论文语境。
- 在 Zotero 原生选区弹窗中增加“AI 智译”按钮。
- 默认使用 DeepSeek `deepseek-v4-flash` 非思考模式。
- 支持任意 OpenAI-compatible `chat/completions` 接口。
- 论文语境卡按文献缓存，重复打开不再消耗全文通读费用。
- API Key 只写入本机 Zotero 偏好设置，不包含在 XPI 中。
- 可与现有 Translate for Zotero 插件同时安装。

## 安装与配置

1. 在 Zotero 中打开“工具 → 插件”。
2. 点击右上角齿轮，选择“Install Plugin From File…”。
3. 选择 `dist/ai-paper-context-translator-0.1.8.xpi`。
4. 重启 Zotero。
5. 打开“工具 → AI 论文语境智译设置…”，依次填写 API Key、Base URL 和模型。

DeepSeek 推荐配置：

- Base URL：`https://api.deepseek.com`
- Model：`deepseek-v4-flash`

选择该默认模型的依据：DeepSeek 官方当前将 `deepseek-v4-flash` 定位为快速、低成本模型，支持 1M 上下文；旧模型名 `deepseek-chat` 将于 2026-07-24 停用。详见 [DeepSeek 模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)。

## 使用

打开一篇 PDF 后，插件会在后台建立论文语境。在 PDF 中选中文字，在弹出的原生菜单里点击“AI 智译”，译文会显示在阅读器右下角的持久卡片中；原生选区菜单关闭后，翻译仍会继续。

## 隐私与缓存

- 使用云端 API 时，论文全文和选中文字会发送给所配置的 API 服务商。
- 论文语境卡默认缓存到 Zotero 数据目录下的 `smart-context-translate-cache`，不会写入插件源码目录或 Git 仓库。
- 插件启动时会优先从当前 Windows 用户环境变量 `zotero_translator` 读取 API Key，并同步到 Zotero 本机配置。若对未发表或敏感论文有保密要求，应改用本地 OpenAI-compatible 模型服务。

## 构建

在 PowerShell 中运行：

```powershell
.\build.ps1
```

构建产物位于 `dist` 文件夹。

## 自动更新

插件通过仓库根目录的 `updates.json` 检查新版本。发布新版本时，需要同步更新 `plugin/manifest.json`、`updates.json` 和 `dist` 中的 XPI 文件。

## 开发依据

- [Zotero 7+ Reader 插件事件接口](https://www.zotero.org/support/dev/zotero_7_for_developers)
- 本机 Zotero 9.0.6 内置源码中的 `Zotero.Reader.registerEventListener`、`Zotero.PDFWorker.getFullText` 与 `Zotero.HTTP.request` 接口
