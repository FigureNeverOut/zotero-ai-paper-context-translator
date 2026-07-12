"use strict";

var SmartContextTranslate = {
  pluginID: "ai-paper-context-translator@example.com",
  prefPrefix: "extensions.zotero.smartcontext.",
  states: new Map(),
  menuIDs: ["smart-context-translate-settings"],

  getPref(name, fallback = "") {
    const value = Zotero.Prefs.get(this.prefPrefix + name, true);
    return value === undefined || value === null || value === "" ? fallback : value;
  },

  setPref(name, value) {
    Zotero.Prefs.set(this.prefPrefix + name, value, true);
  },

  log(message) {
    Zotero.debug(`[AI 论文语境智译] ${message}`);
  },

  async startup() {
    const systemAPIKey = String(Services.env.get("zotero_translator") || "").trim();
    if (systemAPIKey) {
      this.setPref("apiKey", systemAPIKey);
      this.log("API Key loaded from the zotero_translator user environment variable");
    }

    this.selectionHandler = event => this.renderSelectionPopup(event);
    this.toolbarHandler = event => this.renderToolbar(event);
    Zotero.Reader.registerEventListener(
      "renderTextSelectionPopup",
      this.selectionHandler,
      this.pluginID
    );
    Zotero.Reader.registerEventListener(
      "renderToolbar",
      this.toolbarHandler,
      this.pluginID
    );

    for (const win of Zotero.getMainWindows()) {
      this.onMainWindowLoad(win);
    }

    for (const reader of Zotero.Reader._readers || []) {
      this.prepareReader(reader).catch(error => this.reportError(error));
    }
    this.log("插件已启动");
  },

  shutdown() {
    for (const win of Zotero.getMainWindows()) {
      this.onMainWindowUnload(win);
    }
    this.states.clear();
    this.log("插件已停止");
  },

  onMainWindowLoad(win) {
    const doc = win.document;
    if (doc.getElementById(this.menuIDs[0])) return;
    const popup = doc.getElementById("menu_ToolsPopup");
    if (!popup) return;

    const item = doc.createXULElement("menuitem");
    item.id = this.menuIDs[0];
    item.setAttribute("label", "AI 论文语境智译设置…");
    item.addEventListener("command", () => this.configure(win));
    popup.appendChild(item);
  },

  onMainWindowUnload(win) {
    for (const id of this.menuIDs) {
      win.document.getElementById(id)?.remove();
    }
  },

  configure(win = null) {
    const parent = win || Zotero.getMainWindow();
    const apiKey = { value: String(this.getPref("apiKey", "")) };
    if (!Services.prompt.promptPassword(
      parent,
      "AI 论文语境智译",
      "请输入 DeepSeek API Key（仅保存在本机 Zotero 配置中）：",
      apiKey,
      null,
      {}
    )) return false;

    const endpoint = { value: String(this.getPref("endpoint", "https://api.deepseek.com")) };
    if (!Services.prompt.prompt(
      parent,
      "AI 接口地址",
      "OpenAI-compatible Base URL：",
      endpoint,
      null,
      {}
    )) return false;

    const model = { value: String(this.getPref("model", "deepseek-v4-flash")) };
    if (!Services.prompt.prompt(
      parent,
      "AI 模型",
      "模型名称（论文翻译推荐 deepseek-v4-flash）：",
      model,
      null,
      {}
    )) return false;

    this.setPref("apiKey", apiKey.value.trim());
    this.setPref("endpoint", endpoint.value.trim().replace(/\/+$/, ""));
    this.setPref("model", model.value.trim());
    Services.prompt.alert(
      parent,
      "AI 论文语境智译",
      "设置已保存。打开论文后会在后台通读；选中文字并点击“AI 智译”即可。"
    );
    return true;
  },

  renderToolbar({ reader, doc, append }) {
    const badge = doc.createElement("div");
    badge.textContent = this.getPref("apiKey", "") ? "AI 通读中…" : "AI 待配置";
    badge.title = this.getPref("apiKey", "")
      ? "AI 正在后台建立论文语境"
      : "请在 Zotero 的“工具”菜单中配置 AI 论文语境智译";
    badge.style.cssText = [
      "font-size:11px",
      "line-height:20px",
      "padding:0 7px",
      "margin:0 3px",
      "border-radius:10px",
      "background:var(--fill-quinary, rgba(127,127,127,.14))",
      "color:var(--fill-secondary, inherit)",
      "white-space:nowrap"
    ].join(";");
    append(badge);

    if (!this.getPref("apiKey", "")) return;
    this.prepareReader(reader)
      .then(state => {
        badge.textContent = state?.paperContext ? "AI 已通读" : "AI 可翻译";
        badge.title = state?.paperContext
          ? "论文语境已准备，可选中文字进行智能翻译"
          : "未能建立全文语境，将使用局部上下文翻译";
      })
      .catch(error => {
        badge.textContent = "AI 通读失败";
        badge.title = this.errorMessage(error);
        this.reportError(error);
      });
  },

  showFloatingResult(doc, initialText) {
    const id = "smart-context-translate-floating-result";
    let card = doc.getElementById(id);
    if (!card) {
      card = doc.createElement("section");
      card.id = id;
      card.style.cssText = [
        "position:fixed",
        "right:24px",
        "bottom:24px",
        "z-index:2147483647",
        "width:min(480px,calc(100vw - 48px))",
        "padding:12px",
        "border:1px solid var(--fill-quarternary,rgba(127,127,127,.28))",
        "border-radius:10px",
        "background:var(--material-background,#fff)",
        "color:var(--fill-primary,#202124)",
        "box-shadow:0 8px 28px rgba(0,0,0,.24)"
      ].join(";");

      const header = doc.createElement("div");
      header.style.cssText = "display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-weight:600;";
      const title = doc.createElement("span");
      title.textContent = "AI 论文语境智译";
      const close = doc.createElement("button");
      close.type = "button";
      close.textContent = "×";
      close.title = "关闭";
      close.style.cssText = "border:0;background:transparent;color:inherit;font-size:20px;line-height:1;cursor:pointer;padding:0 3px;";
      close.addEventListener("click", () => card.remove());
      header.append(title, close);

      const textarea = doc.createElement("textarea");
      textarea.readOnly = true;
      textarea.rows = 5;
      textarea.setAttribute("aria-label", "AI 论文语境智译结果");
      textarea.style.cssText = [
        "box-sizing:border-box",
        "width:100%",
        "min-height:92px",
        "max-height:40vh",
        "resize:vertical",
        "border:0",
        "border-radius:6px",
        "padding:9px",
        "font:13px/1.6 inherit",
        "background:var(--fill-quinary,rgba(127,127,127,.12))",
        "color:inherit"
      ].join(";");
      card.append(header, textarea);
      doc.body.append(card);
    }
    const textarea = card.querySelector("textarea");
    textarea.value = initialText;
    return textarea;
  },

  renderSelectionPopup({ reader, doc, params, append }) {
    const selectedText = String(params?.annotation?.text || "").trim();
    if (!selectedText) return;

    const nativePopup = doc.querySelector(".selection-popup");
    if (nativePopup) nativePopup.style.maxWidth = "560px";

    const container = doc.createElement("div");
    container.style.cssText = "display:flex;flex-direction:column;gap:6px;max-width:520px;padding:3px 1px;";

    const row = doc.createElement("div");
    row.style.cssText = "display:flex;align-items:center;gap:6px;";

    const button = doc.createElement("button");
    button.type = "button";
    button.classList.add("toolbar-button", "wide-button");
    button.textContent = "AI 智译";
    button.title = "结合论文全文、当前段落和术语表翻译";
    button.style.cssText = [
      "border:0",
      "border-radius:6px",
      "padding:5px 10px",
      "cursor:pointer",
      "font-size:12px",
      "font-weight:600",
      "background:#4f6bed",
      "color:white"
    ].join(";");

    const settings = doc.createElement("button");
    settings.type = "button";
    settings.classList.add("toolbar-button");
    settings.textContent = "⚙";
    settings.title = "配置模型和 API Key";
    settings.style.cssText = "border:0;background:transparent;cursor:pointer;font-size:15px;padding:3px 5px;";

    const result = doc.createElement("textarea");
    result.readOnly = true;
    result.rows = 3;
    result.setAttribute("aria-label", "AI 智译结果");
    result.style.cssText = [
      "display:none",
      "white-space:pre-wrap",
      "user-select:text",
      "font-size:13px",
      "line-height:1.55",
      "padding:8px 10px",
      "border-radius:6px",
      "background:var(--fill-quinary, rgba(127,127,127,.12))",
      "border:0",
      "width:-moz-available",
      "resize:vertical",
      "max-height:260px",
      "overflow:auto"
    ].join(";");
    result.addEventListener("pointerup", event => event.stopPropagation());
    result.addEventListener("dragstart", event => event.stopPropagation());

    settings.addEventListener("click", () => {
      this.configure();
    });

    button.addEventListener("click", async () => {
      if (!this.getPref("apiKey", "") && !this.configure()) return;

      const floatingResult = this.showFloatingResult(doc, "正在读取论文语境并翻译，请稍候…");
      button.disabled = true;
      button.style.opacity = ".65";
      button.textContent = "正在智译…";
      result.style.display = "block";
      result.value = "正在读取论文语境并翻译，请稍候…";
      try {
        const translated = await this.translateSelection(reader, selectedText);
        result.value = translated;
        floatingResult.value = translated;
        button.textContent = "重新智译";
      }
      catch (error) {
        const errorText = "翻译失败：" + this.errorMessage(error);
        result.value = errorText;
        floatingResult.value = errorText;
        button.textContent = "重试";
        this.reportError(error);
      }
      finally {
        button.disabled = false;
        button.style.opacity = "1";
      }
    });

    row.append(button, settings);
    container.append(row, result);
    append(container);
  },

  getReaderItem(reader) {
    return reader?._item || Zotero.Items.get(reader?._itemID);
  },

  async prepareReader(reader, force = false) {
    const item = this.getReaderItem(reader);
    if (!item || !item.isPDFAttachment?.()) return null;

    if (!force && this.states.get(item.id)?.promise) {
      return this.states.get(item.id).promise;
    }

    const state = this.states.get(item.id) || {
      itemID: item.id,
      fullText: "",
      paperContext: "",
      promise: null
    };
    const promise = this.buildPaperState(item, state, force);
    state.promise = promise;
    this.states.set(item.id, state);
    return promise;
  },

  async buildPaperState(item, state, force) {
    const extracted = await Zotero.PDFWorker.getFullText(item.id, null, true);
    state.fullText = this.cleanText(extracted?.text || "");
    if (!state.fullText) {
      throw new Error("没有从 PDF 中提取到文本；扫描版 PDF 需要先 OCR");
    }

    if (!force) {
      const cached = await this.readContextCache(item);
      if (cached?.paperContext) {
        state.paperContext = cached.paperContext;
        return state;
      }
    }

    if (!this.getPref("apiKey", "")) return state;
    const parent = item.parentID ? await Zotero.Items.getAsync(item.parentID) : null;
    const title = parent?.getField("title") || item.getField("title") || "未知标题";
    const maxChars = Number(this.getPref("contextMaxChars", 600000)) || 600000;
    const paperText = this.limitPaperText(state.fullText, maxChars);
    const paperContext = await this.callAI([
      {
        role: "system",
        content: [
          "你是具身智能、机器人学习与多模态学习领域的论文精读助手。",
          "请通读论文并建立供后续翻译使用的论文级语境卡。",
          "必须忠实于原文，不补造结论；作者自定义概念、模型名、数据集名保留英文。",
          "术语表要特别处理 VLA、world model、policy、action、latent、manipulation、navigation 等领域词。"
        ].join("\n")
      },
      {
        role: "user",
        content: [
          `论文标题：${title}`,
          "请用简体中文输出一份紧凑的论文语境卡，包含：研究问题、核心思路、方法模块关系、关键术语中英对照、实验与结论、容易误译的作者自定义表达。总长度不超过 3000 个汉字。",
          "\n--- 论文全文开始 ---\n",
          paperText,
          "\n--- 论文全文结束 ---"
        ].join("\n")
      }
    ], 3200);

    state.paperContext = paperContext.trim();
    await this.writeContextCache(item, {
      version: 1,
      itemKey: item.key,
      title,
      createdAt: new Date().toISOString(),
      paperContext: state.paperContext
    });
    return state;
  },

  async translateSelection(reader, selectedText) {
    const state = await this.prepareReader(reader);
    const paperContext = state?.paperContext || "尚未生成论文级语境卡，请仅依据局部上下文谨慎翻译。";
    const localContext = this.findLocalContext(state?.fullText || "", selectedText, 5000);
    const target = String(this.getPref("targetLanguage", "简体中文"));

    const translation = await this.callAI([
      {
        role: "system",
        content: [
          "你是具身智能与机器人学习领域的专业学术翻译。",
          `目标语言：${target}。`,
          "结合论文级语境和选段附近上下文翻译，禁止逐词硬译。",
          "保持原意、逻辑强度、否定和限定条件；不添加作者没有表达的判断。",
          "公式、变量、模型名、数据集名、缩写保持不变。",
          "领域术语首次出现可写作“中文（English）”，之后保持中文译法一致。",
          "只输出译文；除非原文确有歧义，不要增加总结、分析或前言。",
          "\n【论文级语境卡】\n" + paperContext
        ].join("\n")
      },
      {
        role: "user",
        content: [
          "【选段附近上下文，仅用于消歧，不要整段翻译】",
          localContext,
          "\n【需要翻译的选中文字】",
          selectedText.slice(0, 20000)
        ].join("\n")
      }
    ], 2200);
    return translation.trim();
  },

  async callAI(messages, maxTokens) {
    const apiKey = String(this.getPref("apiKey", "")).trim();
    if (!apiKey) throw new Error("尚未配置 API Key");
    const endpoint = String(this.getPref("endpoint", "https://api.deepseek.com")).replace(/\/+$/, "");
    const model = String(this.getPref("model", "deepseek-v4-flash"));
    const url = endpoint.endsWith("/chat/completions")
      ? endpoint
      : endpoint + "/chat/completions";
    const body = {
      model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.15,
      stream: false
    };
    if (/deepseek\.com/i.test(endpoint) && /^deepseek-v4-/i.test(model)) {
      body.thinking = { type: "disabled" };
    }

    let xhr;
    try {
      xhr = await Zotero.HTTP.request("POST", url, {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(body),
        responseType: "json",
        timeout: 180000
      });
    }
    catch (error) {
      const apiMessage = error?.xmlhttp?.response?.error?.message
        || error?.xmlhttp?.responseText
        || error?.message;
      throw new Error(apiMessage || "AI 接口请求失败");
    }

    const content = xhr?.response?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(xhr?.response?.error?.message || "AI 接口没有返回译文");
    }
    return content;
  },

  cleanText(text) {
    return String(text)
      .replace(/\u0000/g, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  },

  limitPaperText(text, maxChars) {
    if (text.length <= maxChars) return text;
    const headSize = Math.floor(maxChars * 0.3);
    const tailSize = Math.floor(maxChars * 0.15);
    const middleBudget = maxChars - headSize - tailSize;
    const chunks = 7;
    const chunkSize = Math.floor(middleBudget / chunks);
    const parts = [text.slice(0, headSize)];
    for (let i = 1; i <= chunks; i++) {
      const center = Math.floor((text.length * i) / (chunks + 1));
      parts.push(text.slice(center - Math.floor(chunkSize / 2), center + Math.ceil(chunkSize / 2)));
    }
    parts.push(text.slice(-tailSize));
    return parts.join("\n\n[为适应模型上下文，此处跨页采样]\n\n");
  },

  findLocalContext(fullText, selectedText, radius) {
    if (!fullText) return "（未取得局部上下文）";
    const normalizedText = fullText.replace(/\s+/g, " ");
    const needle = selectedText.replace(/\s+/g, " ").slice(0, 160);
    const index = normalizedText.indexOf(needle);
    if (index < 0) return normalizedText.slice(0, Math.min(radius * 2, normalizedText.length));
    return normalizedText.slice(Math.max(0, index - radius), Math.min(normalizedText.length, index + selectedText.length + radius));
  },

  getCacheDir() {
    return String(this.getPref(
      "cacheDir",
      PathUtils.join(Zotero.DataDirectory.dir, "smart-context-translate-cache")
    ));
  },

  getCachePath(item) {
    const safeKey = `${item.libraryID}-${item.key}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    return PathUtils.join(this.getCacheDir(), safeKey + ".json");
  },

  async readContextCache(item) {
    const path = this.getCachePath(item);
    if (!await IOUtils.exists(path)) return null;
    try {
      return JSON.parse(await Zotero.File.getContentsAsync(path));
    }
    catch (error) {
      this.reportError(error);
      return null;
    }
  },

  async writeContextCache(item, data) {
    const dir = this.getCacheDir();
    await IOUtils.makeDirectory(dir, { ignoreExisting: true });
    await Zotero.File.putContentsAsync(this.getCachePath(item), JSON.stringify(data, null, 2));
  },

  errorMessage(error) {
    return String(error?.message || error || "未知错误").replace(/^Error:\s*/, "");
  },

  reportError(error) {
    Zotero.logError(error);
    this.log(this.errorMessage(error));
  }
};
