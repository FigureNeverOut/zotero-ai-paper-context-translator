var chromeHandle;

function install(data, reason) {}

async function startup({ id, version, resourceURI, rootURI }, reason) {
  await Zotero.initializationPromise;
  if (Zotero.uiReadyPromise) {
    await Zotero.uiReadyPromise;
  }

  if (!rootURI) {
    rootURI = resourceURI.spec;
  }

  const context = {
    Zotero,
    Services,
    Components,
    IOUtils,
    PathUtils,
    rootURI
  };
  context._globalThis = context;

  Services.scriptloader.loadSubScript(rootURI + "content/smartTranslate.js", context);
  Zotero.SmartContextTranslate = context.SmartContextTranslate;
  await Zotero.SmartContextTranslate.startup();
}

function onMainWindowLoad({ window }, reason) {
  Zotero.SmartContextTranslate?.onMainWindowLoad(window);
}

function onMainWindowUnload({ window }, reason) {
  Zotero.SmartContextTranslate?.onMainWindowUnload(window);
}

function shutdown({ id }, reason) {
  if (reason === APP_SHUTDOWN) return;
  Zotero.SmartContextTranslate?.shutdown();
  delete Zotero.SmartContextTranslate;
  if (chromeHandle) {
    chromeHandle.destruct();
    chromeHandle = null;
  }
}

function uninstall(data, reason) {}
