"use strict";
// content.js のうち、DOM / CSSOM に触れる判定ロジックのテスト。
// 本物の DOM は使わず、判定に必要な最小限のスタブ（要素・スタイルシート）を渡す。
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./helpers");

const NODE = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
const CSSRULE = { STYLE_RULE: 1, MEDIA_RULE: 4 };

// ---- スタブ作り ----
function styleDecl(obj) {
  obj = obj || {};
  return { getPropertyValue: (n) => (obj[n] === undefined ? "" : obj[n]) };
}
function textNode(t) { return { nodeType: 3, textContent: t }; }
function el(opts) {
  opts = opts || {};
  const e = {
    nodeType: 1,
    tagName: opts.tag || "DIV",
    classList: { contains: (c) => (opts.classes || []).includes(c) },
    childNodes: opts.children || [textNode("hello")],
    style: styleDecl(opts.inline),
    parentNode: opts.parent || null,
    matches: (sel) => (opts.matches || []).includes(sel),
    getBoundingClientRect: () => opts.rect || { left: 0, top: 0, width: 100, height: 20 },
    contains: (o) => { for (let n = o; n; n = n.parentNode) if (n === e) return true; return false; },
    _computed: Object.assign({ display: "block", visibility: "visible", opacity: "1", fontSize: "16px" }, opts.computed),
    _vars: opts.vars || {},
  };
  return e;
}
function styleRule(selectorText, props) {
  return { type: CSSRULE.STYLE_RULE, selectorText, style: styleDecl(props) };
}
function mediaRule(mediaText, rules) {
  return { type: CSSRULE.MEDIA_RULE, media: { mediaText }, conditionText: mediaText, cssRules: rules };
}

function loadWith(sheets, mediaMatches) {
  const doc = {
    readyState: "complete",
    addEventListener() {},
    styleSheets: sheets || [],
    body: { id: "body" },
    documentElement: { scrollLeft: 0, scrollTop: 0 },
  };
  const win = {
    location: { href: "https://example.com/" },
    innerWidth: 1000, innerHeight: 800, pageXOffset: 0, pageYOffset: 0,
    getComputedStyle: (e) => ({
      display: e._computed.display, visibility: e._computed.visibility, opacity: e._computed.opacity,
      fontSize: e._computed.fontSize,
      getPropertyValue: (n) => e._vars[n] || "",
    }),
    matchMedia: (q) => ({ matches: !!(mediaMatches && mediaMatches[q]) }),
  };
  const api = load(
    "content.js",
    ["hasDirectTextNode", "shouldSkipElement", "resolveVarFontSizeForDisplay", "replaceAllVarCallsInFontSize",
     "getAuthorFontSize", "buildFontSizeRuleCache", "resetFontSizeRuleCache",
     "shouldMoveElementUp", "getElementLevel", "findBestPosition", "overlayPositions", "OVERLAY_POSITIONS", "selectorSpecificity"],
    { document: doc, window: win, Node: NODE, CSSRule: CSSRULE }
  );
  api.doc = doc;
  return api;
}

// ---- ラベルを付ける要素の絞り込み ----
test("直下に文字がある要素だけがラベル対象（空白だけ・子要素の文字は対象外）", () => {
  const c = loadWith();
  assert.equal(c.hasDirectTextNode(el({ children: [textNode("a")] })), true);
  assert.equal(c.hasDirectTextNode(el({ children: [textNode("  \n\t ")] })), false);
  assert.equal(c.hasDirectTextNode(el({ children: [{ nodeType: 1, textContent: "inner" }] })), false);
  assert.equal(c.hasDirectTextNode(el({ children: [{ nodeType: 1 }, textNode(" x ")] })), true);
  assert.equal(c.hasDirectTextNode(el({ children: [] })), false);
});

test("見えない・小さすぎる・文字の無い要素にはラベルを付けない", () => {
  const c = loadWith();
  const skip = (o) => c.shouldSkipElement(el(o));
  assert.equal(skip({}), false);
  assert.equal(skip({ tag: "SCRIPT" }), true);
  assert.equal(skip({ tag: "STYLE" }), true);
  assert.equal(skip({ computed: { display: "none" } }), true);
  assert.equal(skip({ computed: { visibility: "hidden" } }), true);
  assert.equal(skip({ computed: { opacity: "0" } }), true);
  assert.equal(skip({ computed: { opacity: "0.5" } }), false);
  assert.equal(skip({ rect: { left: 0, top: 0, width: 1, height: 20 } }), true);
  assert.equal(skip({ rect: { left: 0, top: 0, width: 20, height: 1 } }), true);
  assert.equal(skip({ rect: { left: 0, top: 0, width: 2, height: 2 } }), false);
  assert.equal(skip({ children: [textNode("  ")] }), true);
  // 自分が付けたオーバーレイにはラベルを付けない（自己増殖の防止）
  assert.equal(skip({ classes: ["font-size-overlay"] }), true);
  assert.equal(skip({ classes: ["font-size-mouse-overlay"] }), true);
  assert.equal(c.shouldSkipElement(null), true);
  assert.equal(c.shouldSkipElement({ nodeType: 3 }), true);
});

// ---- var() の展開 ----
test("var() は計算済みのカスタムプロパティで置き換える（入れ子・calc 内・フォールバック）", () => {
  const c = loadWith();
  const e = el({ vars: { "--a": "18px", "--b": "var(--a)", "--empty": "" } });
  assert.equal(c.resolveVarFontSizeForDisplay("var(--a)", e).text, "18px");
  assert.equal(c.resolveVarFontSizeForDisplay("var(--b)", e).text, "18px");
  assert.equal(c.resolveVarFontSizeForDisplay("calc(var(--a) * 2)", e).text, "calc(18px * 2)");
  assert.equal(c.resolveVarFontSizeForDisplay("var(--missing, 14px)", e).text, "14px");
  assert.equal(c.resolveVarFontSizeForDisplay("var(--missing, var(--a))", e).text, "18px");
  // var() が無い値はそのまま、author 由来のまま
  const plain = c.resolveVarFontSizeForDisplay("1.5rem", e);
  assert.equal(plain.text, "1.5rem");
  assert.equal(plain.usedComputedFallback, false);
});

test("var() が解決できないとき（未定義・循環）は計算値に切り替え、無限ループしない", () => {
  const c = loadWith();
  const e = el({ computed: { fontSize: "21px" }, vars: { "--x": "var(--y)", "--y": "var(--x)", "--self": "var(--self)" } });
  for (const v of ["var(--missing)", "var(--x)", "var(--self)"]) {
    const r = c.resolveVarFontSizeForDisplay(v, e);
    assert.equal(r.text, "21px", v);
    assert.equal(r.usedComputedFallback, true, v);
  }
});

// ---- 作者指定のサイズの取り出し ----
test("getAuthorFontSize: inline の font-size と font ショートハンド", () => {
  const c = loadWith();
  assert.deepEqual({ ...c.getAuthorFontSize(el({ inline: { "font-size": " 2em " } })) }, { text: "2em", fromAuthor: true });
  assert.deepEqual({ ...c.getAuthorFontSize(el({ inline: { font: "italic 700 13px/1.4 Arial" } })) }, { text: "13px", fromAuthor: true });
  // inline の font-size が font ショートハンドより優先
  assert.equal(c.getAuthorFontSize(el({ inline: { "font-size": "10px", font: "20px serif" } })).text, "10px");
});

test("getAuthorFontSize: どのルールにも当たらなければ計算値（fromAuthor=false）", () => {
  const c = loadWith([{ cssRules: [styleRule("h1", { "font-size": "40px" })] }]);
  const r = c.getAuthorFontSize(el({ computed: { fontSize: "16px" }, matches: ["p"] }));
  assert.deepEqual({ ...r }, { text: "16px", fromAuthor: false });
});

test("getAuthorFontSize: 詳細度が高いルールが勝ち、同じなら後ろのルールが勝つ", () => {
  const sheet = {
    cssRules: [
      styleRule(".a", { "font-size": "10px" }),
      styleRule("#b", { "font-size": "20px" }),
      styleRule(".a", { "font-size": "30px" }),
      styleRule("p", { "font-size": "40px" }),
    ],
  };
  const c = loadWith([sheet]);
  // .a だけ当たる: 同じ詳細度なら後の 30px
  assert.equal(c.getAuthorFontSize(el({ matches: [".a"] })).text, "30px");
  // #b が当たれば、後ろにある .a(30px) より優先
  assert.equal(c.getAuthorFontSize(el({ matches: [".a", "#b"] })).text, "20px");
  // 詳細度が低い p は後ろにあっても負ける
  assert.equal(c.getAuthorFontSize(el({ matches: [".a", "p"] })).text, "30px");
});

test("getAuthorFontSize: セレクタのカンマ区切り・font ショートハンド・別シートの順序", () => {
  const sheets = [
    { cssRules: [styleRule("h1, h2 , .t", { font: "bold 28px/1.2 serif" })] },
    { cssRules: [styleRule("h2", { "font-size": "1.5rem" })] },
  ];
  const c = loadWith(sheets);
  assert.equal(c.getAuthorFontSize(el({ matches: [".t"] })).text, "28px");
  assert.equal(c.getAuthorFontSize(el({ matches: ["h1"] })).text, "28px");
  // h2 は両方に当たる。同じ詳細度なので後のシート
  assert.equal(c.getAuthorFontSize(el({ matches: ["h2"] })).text, "1.5rem");
});

test("getAuthorFontSize: 読めないシート（クロスオリジン）があっても他のルールは使う", () => {
  const blocked = {};
  Object.defineProperty(blocked, "cssRules", { get() { throw new Error("SecurityError"); } });
  const c = loadWith([blocked, { cssRules: [styleRule("p", { "font-size": "15px" })] }]);
  assert.equal(c.getAuthorFontSize(el({ matches: ["p"] })).text, "15px");
});

test("getAuthorFontSize: 当たらない @media の中のルールは使わない", () => {
  // 幅が足りないときの @media (min-width: 1200px) の 50px を、ラベルに出してはいけない
  const sheet = {
    cssRules: [
      styleRule(".t", { "font-size": "16px" }),
      mediaRule("(min-width: 1200px)", [styleRule(".t", { "font-size": "50px" })]),
    ],
  };
  const e = () => el({ matches: [".t"] });
  assert.equal(loadWith([sheet], { "(min-width: 1200px)": false }).getAuthorFontSize(e()).text, "16px");
  // 条件を満たしているときは @media 側（後ろ）が勝つ
  assert.equal(loadWith([sheet], { "(min-width: 1200px)": true }).getAuthorFontSize(e()).text, "50px");
});

// ---- 重なったラベルの避け方 ----
test("要素の階層差の数え方と、どちらのラベルを上にずらすか", () => {
  const c = loadWith();
  const body = c.doc.body;
  const outer = el({ parent: body });
  const inner = el({ parent: outer });
  const sibling = el({ parent: outer });
  assert.equal(c.getElementLevel(outer), 0);
  assert.equal(c.getElementLevel(inner), 1);
  assert.equal(c.shouldMoveElementUp(inner, sibling), true);   // 兄弟は同じ階層 → ずらす
  assert.equal(c.shouldMoveElementUp(inner, outer), true);     // 相手が親 → ずらす
  assert.equal(c.shouldMoveElementUp(outer, inner), false);    // 相手が子（深い側）→ ずらさない
});

test("ラベル位置：画面からはみ出す位置は選ばない", () => {
  const c = loadWith();
  c.overlayPositions.clear();
  const P = c.OVERLAY_POSITIONS;
  // 画面の左上端に接する要素。左上(2,2)は入るので top-left
  let r = c.findBestPosition({ left: 0, top: 0, width: 200, height: 100 }, 40, 20, null);
  assert.equal(r.position, P.TOP_LEFT);
  // 画面（1000x800）の右端を越える幅の要素：右寄せの候補は画面外なので使わない
  r = c.findBestPosition({ left: 900, top: 10, width: 400, height: 100 }, 40, 20, null);
  assert.ok(r.rect.left + 40 <= 1000, "右にはみ出している: " + r.rect.left);
  assert.ok(r.rect.left >= 0 && r.rect.top >= 0);
});

test("ラベル位置：先に置かれたラベルと重なるなら別の角を選ぶ", () => {
  const c = loadWith();
  c.overlayPositions.clear();
  const P = c.OVERLAY_POSITIONS;
  const elRect = { left: 100, top: 100, width: 300, height: 100 };
  const first = c.findBestPosition(elRect, 40, 20, null);
  assert.equal(first.position, P.TOP_LEFT);
  c.overlayPositions.set(el(), { left: first.rect.left, top: first.rect.top, width: 40, height: 20 });
  const second = c.findBestPosition(elRect, 40, 20, null);
  assert.notEqual(second.position, P.TOP_LEFT);
  const a = first.rect, b = second.rect;
  const overlap = !(a.left + 40 < b.left || b.left + 40 < a.left || a.top + 20 < b.top || b.top + 20 < a.top);
  assert.equal(overlap, false);
});

// ---- 詳細度（モダンな CSS） ----
test("セレクタの詳細度: :where() は 0、:is() / :not() は引数のうち最大", () => {
  const c = loadWith();
  const f = (s) => Array.from(c.selectorSpecificity(s));
  assert.deepEqual(f(":where(.a .b)"), [0, 0, 0]);
  assert.deepEqual(f("p:where(.a)"), [0, 0, 1]);
  assert.deepEqual(f(":is(.a, #b)"), [1, 0, 0]);
  assert.deepEqual(f("ul :is(li, p.x) a"), [0, 1, 3]);
  assert.deepEqual(f(".a:not(.b)"), [0, 2, 0]);
  assert.deepEqual(f("a:not(#x, .y)"), [1, 0, 1]);
});

test("getAuthorFontSize: :where() で書かれたリセットは、通常のクラスのルールに負ける", () => {
  const sheet = {
    cssRules: [
      styleRule(".t", { "font-size": "18px" }),
      // 後ろにあるが詳細度 0 なので .t に負ける
      styleRule(":where(.t)", { "font-size": "12px" }),
    ],
  };
  const c = loadWith([sheet]);
  assert.equal(c.getAuthorFontSize(el({ matches: [".t", ":where(.t)"] })).text, "18px");
});
