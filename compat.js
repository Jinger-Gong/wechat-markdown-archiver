"use strict";
// 仅在扩展页使用。按接口能力选择实现，不依赖浏览器名称或 User-Agent。
const wechatOrigin = "https://mp.weixin.qq.com/*";
const archiveAPI = (() => {
  const chromeAPI = globalThis.chrome;
  const browserAPI = globalThis.browser;
  const api = chromeAPI?.runtime?.getManifest ? chromeAPI : browserAPI;
  const manifest = api?.runtime?.getManifest?.();
  const supports = (area, method) => typeof api?.[area]?.[method] === "function";

  function call(area, method, arg) {
    if (!supports(area, method)) {
      return Promise.reject(Error("此浏览器缺少 " + area + "." + method + " 接口，请更新浏览器或查看安装教程。"));
    }
    // 在用户点击事件中同步发起授权。回调和 Promise 两种签名只调用一次，
    // 不能为了试探接口而重复申请权限、打开标签页或触发下载。
    return new Promise((resolve, reject) => {
      if (api !== chromeAPI) {
        resolve(api[area][method](arg));
        return;
      }
      const result = api[area][method](arg, value => {
        const error = api.runtime.lastError;
        if (error) reject(Error(error.message || "浏览器未完成操作"));
        else resolve(value);
      });
      if (typeof result?.then === "function") result.then(resolve, reject);
    });
  }

  const single = supports("tabs", "query") && supports("scripting", "executeScript");
  const preview = single && supports("tabs", "get") && supports("tabs", "create") && supports("runtime", "getURL");
  const batch = preview && supports("permissions", "contains") && supports("permissions", "request")
    && !!manifest?.optional_host_permissions?.includes(wechatOrigin);
  const folder = typeof window.showDirectoryPicker === "function";
  const picker = typeof window.showSaveFilePicker === "function";
  return {
    version: manifest?.version,
    single, preview, batch, folder, picker,
    notice: !single ? "当前环境缺少标签页或脚本接口，请从支持 Manifest V3 的浏览器扩展栏打开。"
      : !preview ? "此版本仅支持直接下载当前文章，请更新浏览器后再试预览和批量。"
      : !batch ? "缺少可选站点授权接口，可使用单篇下载和预览。"
      : "",
    currentTab: async () => (await call("tabs", "query", {active:true, currentWindow:true}))[0],
    open: path => call("tabs", "create", {url:api.runtime.getURL(path)}),
    tab: id => call("tabs", "get", id),
    articles: () => call("tabs", "query", {url:wechatOrigin, windowType:"normal"}),
    contains: permission => call("permissions", "contains", permission),
    request: permission => call("permissions", "request", permission),
    execute: injection => call("scripting", "executeScript", injection)
  };
})();
