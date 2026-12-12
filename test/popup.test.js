"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./helpers");

const p = load("popup.js", ["getSiteKey", "canUseSitePermission"]);

test("権限を要求できるのは http/https のページだけ", () => {
  const f = p.canUseSitePermission;
  assert.equal(f("https://example.com/a"), true);
  assert.equal(f("http://localhost:8080/"), true);
  assert.equal(f("chrome://extensions"), false);
  assert.equal(f("chrome-extension://abc/popup.html"), false);
  assert.equal(f("file:///Users/a/b.html"), false);
  assert.equal(f("about:blank"), false);
  assert.equal(f(undefined), false);
  assert.equal(f("not a url"), false);
});

test("popup の getSiteKey は origin を返し、壊れた入力は素通し", () => {
  assert.equal(p.getSiteKey("https://a.example.com:81/x?y#z"), "https://a.example.com:81");
  assert.equal(p.getSiteKey("garbage"), "garbage");
});
