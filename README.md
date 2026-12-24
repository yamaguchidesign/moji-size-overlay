# 文字サイズオーバーレイ（moji-size-overlay）

## テスト

依存パッケージなしで、Node 標準のテストランナーを使う（Node 18 以上）。

```
npm test
```

`content.js` / `background.js` / `popup.js` はモジュールではないので、`test/helpers.js` が最小のスタブ付きの `vm` に読み込んで関数を取り出す。本体のコードにテスト用の記述は入れていない。
