const assert = require("assert");
const fs = require("fs");
const vm = require("vm");

const prefs = new Map([
  ["extensions.zotero.smartcontext.apiKey", "test-key"],
  ["extensions.zotero.smartcontext.endpoint", "https://api.deepseek.com"],
  ["extensions.zotero.smartcontext.model", "deepseek-v4-flash"]
]);
let capturedRequest;

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  PathUtils: { join: (...parts) => parts.join("/") },
  IOUtils: {},
  Services: {},
  Zotero: {
    Prefs: {
      get: key => prefs.get(key),
      set: (key, value) => prefs.set(key, value)
    },
    HTTP: {
      request: async (method, url, options) => {
        capturedRequest = { method, url, options };
        return { response: { choices: [{ message: { content: "测试译文" } }] } };
      }
    },
    DataDirectory: { dir: "cache" },
    Reader: { registerEventListener() {} },
    getMainWindows: () => [],
    debug() {},
    logError() {}
  }
};
vm.createContext(sandbox);
const source = fs.readFileSync(
  require("path").join(__dirname, "..", "plugin", "content", "smartTranslate.js"),
  "utf8"
);
vm.runInContext(source, sandbox);
const addon = sandbox.SmartContextTranslate;

assert(addon, "plugin global should be created");
assert.strictEqual(addon.cleanText("a   b\n\n\n c"), "a b\n\n c");

const local = addon.findLocalContext(
  "before context unique selected phrase after context",
  "unique selected phrase",
  10
);
assert(local.includes("unique selected phrase"));

const longText = "x".repeat(20000);
const limited = addon.limitPaperText(longText, 5000);
assert(limited.length < 7000, "sampled paper text should remain bounded");

(async () => {
  const result = await addon.callAI([{ role: "user", content: "hello" }], 100);
  assert.strictEqual(result, "测试译文");
  assert.strictEqual(capturedRequest.method, "POST");
  assert.strictEqual(capturedRequest.url, "https://api.deepseek.com/chat/completions");
  const body = JSON.parse(capturedRequest.options.body);
  assert.strictEqual(body.model, "deepseek-v4-flash");
  assert.deepStrictEqual(body.thinking, { type: "disabled" });
  assert(!capturedRequest.options.body.includes("test-key"), "API key must not be written into request body");
  console.log("Smoke tests passed");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
