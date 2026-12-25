# memo-labo static migration

`memo-labo.com` を PHP 実行なしの静的サイトへ移行するためのリポジトリです。

## 方針

- 現在の公開サイト（ロリポップ）は、切替確認が終わるまで変更しません。
- 記事本文・画像・CSS・GA4・広告・関連記事を静的HTMLへ変換します。
- 公開URLは原則として従来どおり `/dt.php` のような `.php` URLを維持します。
- 静的実体は `dt.html` として生成し、Cloudflare側で `/dt.php` → `/dt.html` を内部的に解決します。
- `/ctd.php/1000` のような不要な PATH_INFO は `/ctd.php` へ301リダイレクトします。

## ビルド

```bash
python tools/build_static.py SOURCE_DIR dist
```

`SOURCE_DIR` には現在の memo-labo.com のソース一式（`data.csv`, PHP記事, `images/`, `icon/`, CSS等）が必要です。

生成先 `dist/` には静的HTML、画像等のアセット、サイト内検索用データ、Cloudflare用 `_worker.js`、ビルドレポートが作られます。

## SEOの検証

静的ページの生成時に、`source/header.php` の既存のSEO用タイトル・説明文を引き継ぎます。関連記事は同じカテゴリのディレクトリ内にリンクし、CSVに残っている実体のない記事を記事一覧・関連記事・検索候補から除きます。

```bash
python -m unittest discover -s tests -p 'test_*.py'
node --test tests/worker.test.mjs
```

全生成ページのサイトマップとcanonicalの一致、関連記事リンク、検索候補、SEOメタデータ、Workerの301転送を確認します。プルリクエストでも同じ検証を実行します。

## 本番切替前チェック

1. ビルドレポートで未変換PHPを確認する。
2. 主要記事（`dt.php`, `ocr.php`, `v0.php`, `dgr.php`, `sog.php` 等）の本文・画像・関連記事を比較する。
3. `/j/` 以下の記事と画像パスを確認する。
4. サイト内検索を確認する。
5. GA4・AdSenseの読み込みを確認する。
6. `.php` URLとPATH_INFOの挙動をCloudflareのテスト用ドメインで確認する。
7. 問題がないことを確認してから `memo-labo.com` の向き先を切り替える。
8. ロリポップは切替直後には解約せず、一定期間バックアップとして残す。

## 注意

DNSや本番ドメインは、テスト環境で確認が終わるまで変更しません。

## 記事管理画面

公開先の `/editor/` を開くと、公開済みの個別記事を検索・選択できます。管理モードをオンにすると、個別記事に編集リンクを表示します（表示設定のみブラウザに記憶されます）。

- 本文編集：ルートの通常記事PHP（標準のheader/footer includeで囲まれた安全なHTML本文）が対象。動的PHP、スクリプト、フォームなどがある記事は本文をロックします。記事のSEO情報は `source/editor-meta.json` に保存されます。
- スクリーンショット：ブラウザ上でWebPに圧縮。新規の圧縮画像だけを `source/images/editor/` に保存します。元画像は保存しません。
- GitHub認証：memo-labo/memo-laboのみを選択した Fine-grained personal access token（Contents: Read and write）。トークンは接続中のみ管理画面のメモリで使用します。希望する場合はブラウザのパスワードマネージャーに保存して、次回は保存済みトークンを選択して再接続できます。自動サインインは行わず、サイトの localStorage・sessionStorage・IndexedDB・URL・Git にトークンを保存しません。
- 公開：保存前に変更内容とGitの元ファイルを照合し、記事・SEO設定・画像を一回のコミットで保存。既存のCloudflareデプロイが開始されます。
- 管理画面はサイトマップの対象外で、広告・計測スクリプトを読み込みません。未認証でも公開記事の編集画面は閲覧できますが、GitHubへの書き込みにはリポジトリ権限が必要です。

ブラウザ編集の自動テスト（GitHubのモックを使用し、実際には公開しません）：

```bash
python -m pip install playwright pillow
python -m playwright install chromium
python tests/editor_browser.py
```

## リアルタイム人気ページランキング

トップページに直近30分（1分単位）の記事閲覧回数の上位10件を表示します。Cloudflare Worker が成功した記事ページのブラウザナビゲーションを記録し、SQLite Durable Object にページパス・分・件数のみを保存します。IPアドレス、Cookie、ユーザー識別子や検索パラメータは保存しません。明らかなボットや先読みは除外しますが厳密なユニークユーザー数ではありません。古い集計は次のアクセス時に削除されます。データはデプロイ以降のもので、GA4の過去データは取り込みません。Workers/Durable Objects の利用枠に従い、集計失敗時も通常の記事を表示します。
