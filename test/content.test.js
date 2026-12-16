"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./helpers");

const c = load("content.js", [
  "extractFontSizeFromShorthand", "findMatchingClosingParen", "splitVarInnerArgs",
  "selectorSpecificity", "compareSpecificity", "calculateOverlayPosition",
  "isOverlapping", "getSiteKey", "OVERLAY_POSITIONS", "isOnlyOwnMutations",
], { Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 } });

test("font ショートハンドから文字サイズを取り出す", () => {
  const f = c.extractFontSizeFromShorthand;
  assert.equal(f("12px/1.5 Arial"), "12px");
  assert.equal(f("italic bold 1.25rem Georgia"), "1.25rem");
  assert.equal(f("700 16PX sans-serif"), "16PX");
  assert.equal(f("normal 14pt serif"), "14pt");
  assert.equal(f("sans-serif"), "");
});

test("font ショートハンドの % 指定も取り出せる", () => {
  // 'font: 150% Arial' は有効な CSS。% の直後は \b にならないため取りこぼす疑い
  assert.equal(c.extractFontSizeFromShorthand("150% Arial"), "150%");
  assert.equal(c.extractFontSizeFromShorthand("bold 120%/1.4 serif"), "120%");
});

test("対応する閉じ括弧を探す", () => {
  const f = c.findMatchingClosingParen;
  assert.equal(f("var(--a)", 3), 7);
  assert.equal(f("var(--a, calc(1px + 2px))", 3), 24);
  assert.equal(f("var(--a", 3), -1);
});

test("var() の引数を名前とフォールバックに分ける", () => {
  const f = c.splitVarInnerArgs;
  assert.deepEqual({ ...f("--size") }, { name: "--size", fallback: "" });
  assert.deepEqual({ ...f("--size, 16px") }, { name: "--size", fallback: "16px" });
  // フォールバック内のカンマ（括弧の中）では分けない
  assert.deepEqual({ ...f("--s, clamp(1px, 2vw, 3px)") }, { name: "--s", fallback: "clamp(1px, 2vw, 3px)" });
  // 最初のカンマだけで分け、残りはフォールバックに残す
  assert.deepEqual({ ...f("--s, a, b") }, { name: "--s", fallback: "a, b" });
});

test("セレクタの詳細度 [id, class/属性/擬似クラス, 要素]", () => {
  const f = (s) => Array.from(c.selectorSpecificity(s));
  assert.deepEqual(f("p"), [0, 0, 1]);
  assert.deepEqual(f(".a"), [0, 1, 0]);
  assert.deepEqual(f("ul li.a"), [0, 1, 2]);
  assert.deepEqual(f("a[href]:hover"), [0, 2, 1]);
  assert.deepEqual(f("*"), [0, 0, 0]);
  // 文字列の中の . や # は数えない
  assert.deepEqual(f('a[title=".x #y"]'), [0, 1, 1]);
});

test("id セレクタは要素セレクタとして二重に数えない", () => {
  const f = (s) => Array.from(c.selectorSpecificity(s));
  assert.deepEqual(f("#a"), [1, 0, 0]);
  assert.deepEqual(f("#a .b p"), [1, 1, 1]);
});

test("詳細度の比較は id > class > 要素の順", () => {
  const cmp = c.compareSpecificity;
  assert.ok(cmp([1, 0, 0], [0, 9, 9]) > 0);
  assert.ok(cmp([0, 1, 0], [0, 0, 9]) > 0);
  assert.ok(cmp([0, 0, 1], [0, 0, 2]) < 0);
  assert.equal(cmp([0, 1, 1], [0, 1, 1]), 0);
});

test("オーバーレイ位置の計算", () => {
  const r = { left: 100, top: 50, width: 200, height: 80 };
  const P = c.OVERLAY_POSITIONS;
  const f = (p) => ({ ...c.calculateOverlayPosition(r, p, 40, 20) });
  assert.deepEqual(f(P.TOP_LEFT), { left: 102, top: 52 });
  assert.deepEqual(f(P.TOP_RIGHT), { left: 258, top: 52 });
  assert.deepEqual(f(P.BOTTOM_LEFT), { left: 102, top: 108 });
  assert.deepEqual(f(P.BOTTOM_RIGHT), { left: 258, top: 108 });
  assert.deepEqual(f(P.CENTER), { left: 180, top: 80 });
  // 未知の位置は左上に落ちる
  assert.deepEqual(f("nonsense"), { left: 102, top: 52 });
});

test("矩形の重なり判定", () => {
  const f = c.isOverlapping;
  const a = { left: 0, top: 0, width: 10, height: 10 };
  assert.equal(f(a, { left: 5, top: 5, width: 10, height: 10 }), true);
  assert.equal(f(a, { left: 20, top: 0, width: 10, height: 10 }), false);
  assert.equal(f(a, { left: 0, top: 20, width: 10, height: 10 }), false);
  assert.equal(f(a, { left: 11, top: 0, width: 10, height: 10 }), false);
  // 対称
  const b = { left: 5, top: 5, width: 10, height: 10 };
  assert.equal(f(a, b), f(b, a));
});

test("サイトキーは origin（パス・クエリを落とす）", () => {
  const f = c.getSiteKey;
  assert.equal(f("https://example.com/a/b?x=1#h"), "https://example.com");
  assert.equal(f("http://localhost:3000/x"), "http://localhost:3000");
  assert.equal(f("not a url"), "not a url");
});

test("自分のオーバーレイだけの変化は再描画の引き金にしない（無限ループ防止）", () => {
  const el = (cls) => ({ nodeType: 1, classList: { contains: (x) => x === cls } });
  const own = el("font-size-overlay");
  const mouse = el("font-size-mouse-overlay");
  const page = el("hero");
  const f = c.isOnlyOwnMutations;
  assert.equal(f([{ type: "childList", target: page, addedNodes: [own], removedNodes: [] }]), true);
  assert.equal(f([{ type: "attributes", target: mouse }]), true);
  assert.equal(f([{ type: "childList", target: mouse, addedNodes: [{ nodeType: 3 }], removedNodes: [] }]), true);
  assert.equal(f([{ type: "childList", target: page, addedNodes: [page], removedNodes: [] }]), false);
  assert.equal(f([{ type: "attributes", target: page }]), false);
  assert.equal(f([{ type: "childList", target: page, addedNodes: [own, page], removedNodes: [] }]), false);
});
