# Nani風 文章リライト（無料MVP）

Vanilla HTML/CSS/JSのみで作成した、ローカル完結の文章リライトWebアプリです。  
外部APIは利用せず、ブラウザ内のルールベース判定だけで動作します。

## 機能

- 3カラムUI（履歴 / 入力 / 出力）
- 3トーン出力（硬め / 標準 / カジュアル）
- Copy → Copied のワンクリックコピー
- 危険ラベルをチップ表示（指摘文は非表示）
- 履歴保存（localStorage、最大15件、個別削除）
- 履歴ON/OFF切替（OFF時は左カラムを非表示にし2カラム化）
- 1日20回の利用上限（localStorageの日付キーで自動リセット）
- 初回のみプライバシー通知（端末内処理）
- PWA対応（manifest + service worker）

## 使い方

1. 入力欄に日本語文を入力（最大2000文字）
2. `整える` を押す
3. 右カラムに標準トーンが表示される
4. タブで `硬め / 標準 / カジュアル` を即時切替
5. `Copy` ボタンでコピー

## ローカル起動

ビルド不要です。任意の静的サーバーで配信してください。

```bash
python3 -m http.server 8000
```

ブラウザで `http://localhost:8000` を開きます。

## GitHub Pages 公開

1. このリポジトリを GitHub に push
2. GitHub リポジトリの **Settings > Pages** を開く
3. **Build and deployment** で `Deploy from a branch` を選択
4. Branch を `main`（または利用ブランチ）/ `/ (root)` に設定
5. 保存後、数分待って公開URLへアクセス

## 保存データ（端末内のみ）

- `nani.history`: 履歴（入力/出力/トーン/時刻）
- `nani.historyEnabled`: 履歴保存ON/OFF
- `nani.dailyUsage`: 日次利用回数
- `nani.privacyClosed`: 初回通知の閉じ状態

