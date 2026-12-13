"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { load } = require("./helpers");

const b = load("background.js", ["originToMatchPattern", "scriptIdForOrigin", "legacyScriptIdForOrigin", "isHttpOrigin"]);

test("http/https の origin だけを許可する", () => {
  assert.equal(b.isHttpOrigin("https://example.com"), true);
  assert.equal(b.isHttpOrigin("http://localhost:3000"), true);
  assert.equal(b.isHttpOrigin("chrome://extensions"), false);
  assert.equal(b.isHttpOrigin("file:///a.html"), false);
  assert.equal(b.isHttpOrigin("chrome-extension://abc"), false);
  assert.equal(b.isHttpOrigin("ftp://example.com"), false);
  assert.equal(b.isHttpOrigin(""), false);
  // 先頭一致のみ。途中に https:// を含むだけの文字列は通さない
  assert.equal(b.isHttpOrigin("javascript:'https://x'"), false);
});

test("match pattern は origin に /* を付ける", () => {
  assert.equal(b.originToMatchPattern("https://example.com"), "https://example.com/*");
});

test("スクリプト ID は英数字と _ だけ・200 文字以内", () => {
  const id = b.scriptIdForOrigin("https://example.com:8080");
  assert.match(id, /^fs-[a-zA-Z0-9_]+$/);
  const long = b.scriptIdForOrigin("https://" + "a".repeat(500) + ".com");
  assert.ok(long.length <= 200);
});

test("別の origin は別の ID になる（http/https・ポート違い）", () => {
  const ids = [
    "https://example.com", "http://example.com", "https://example.com:8080", "https://example-com.jp", "https://example.com.jp",
  ].map(b.scriptIdForOrigin);
  assert.equal(new Set(ids).size, ids.length);
});

test("長い origin でも別の origin は別の ID（200 文字以内）", () => {
  const a = b.scriptIdForOrigin("https://" + "a".repeat(300) + ".com");
  const c = b.scriptIdForOrigin("https://" + "a".repeat(300) + ".org");
  assert.notEqual(a, c);
  assert.ok(a.length <= 200 && c.length <= 200);
  assert.match(a, /^fs-[a-zA-Z0-9_]+$/);
});

test("旧 ID は衝突していた（移行で旧 ID を外す根拠）", () => {
  assert.equal(b.legacyScriptIdForOrigin("https://example-com.jp"), b.legacyScriptIdForOrigin("https://example.com.jp"));
  assert.notEqual(b.scriptIdForOrigin("https://example-com.jp"), b.legacyScriptIdForOrigin("https://example-com.jp"));
});

test("manifest: 拡張が使う権限に広範囲ホストが無い", () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"));
  for (const h of [].concat(m.host_permissions || [])) {
    assert.ok(!/^(\*|<all_urls>|https?:\/\/\*\/\*)/.test(h), "広範囲ホスト: " + h);
  }
  assert.ok(!(m.content_scripts || []).length, "静的 content_scripts は使わない設計（v1.0.2）");
});
