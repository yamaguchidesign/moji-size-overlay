"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");

// content.js / background.js / popup.js はモジュールではないので、
// 最小のスタブを渡した vm の中で読み込み、関数だけ取り出す。
function load(file, names, extraGlobals) {
  const src = fs.readFileSync(path.join(root, file), "utf8");
  const noop = function () {};
  const doc = {
    readyState: "complete",
    addEventListener: noop,
    getElementById: function () { return { addEventListener: noop, checked: false, textContent: "" }; },
  };
  const sandbox = Object.assign(
    {
      URL: URL,
      console: console,
      document: doc,
      window: { location: { href: "https://example.com/" } },
      chrome: {
        storage: { local: { get: noop, set: noop } },
        runtime: { onMessage: { addListener: noop }, onInstalled: { addListener: noop } },
        tabs: { query: function () { return Promise.resolve([]); } },
      },
    },
    extraGlobals || {}
  );
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src + "\n;globalThis.__exp = {" + names.join(",") + "};", sandbox, { filename: file });
  return sandbox.__exp;
}

module.exports = { load };
