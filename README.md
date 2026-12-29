# BlueTalk

**大切な人と、いつでもつながる。**

BlueTalk は、Web ブラウザーで利用できる日本語のチャットサービスです。
2026年6月29日、BlueChat として公開を開始しました。

[![Current version](https://img.shields.io/badge/version-3.102.0-1677e8)](https://bluetalk.by-youhei.workers.dev/)
[![Deploy BlueTalk](https://github.com/d51youkun/d51youkun.github.io/actions/workflows/deploy-bluetalk.yml/badge.svg)](https://github.com/d51youkun/d51youkun.github.io/actions/workflows/deploy-bluetalk.yml)

## 利用する

- **[BlueTalk 本体](https://bluetalk.by-youhei.workers.dev/)** — 現在のサービス
- [BlueTalk ミラー](https://bluetalk.pages.dev/) — Cloudflare Pages

### v3.102.0 — 通話・グループ招待・友だち申請
検索からは申請と承認で友だちになります。マイQRは5分間・1回限りで、読み取ると即追加されます。グループのメンバー画面から参加していない友だちを招待できます。

### v3.101.3 — トークの読み込みを高速化
会話ごとに最新50件を表示し、上にスクロールすると以前の履歴を追加。更新時は新着を差分取得。

### v3.101.2 — タブ表示修正

- iPad・スマホで下部タブが消える問題を修正。表示領域を確保し、旧オーバーレイ制御からネイティブタブを分離。
- スマホのトーク内ではタブを隠し、戻ると再表示。

### v3.101.1 — 全画面 Liquid Glass

- iPad：左にトーク一覧とタブ、右に会話を同時表示する2ペイン。
- スマートフォン：トーク一覧から会話画面へ遷移。トーク中は下部ナビゲーションを隠し、入力欄を画面下部に固定。
- ダークテーマをデフォルトとし、アクセントカラーは青。ライトテーマの設定も維持。
- トーク一覧、会話、入力欄、タブ、設定、ポップアップの素材感をLiquid Glassで統一。
- トーク名の検索、読みやすい会話、既存機能を生かしたナビゲーション。
- アカウント情報、ログイン状態、メッセージ、友だち、投稿、メディアの保存形式およびバックエンド処理は今回の UI 更新で変更しません。

## BlueTalk の歴史

**サービス開始：2026年6月29日 15:23:22（日本時間）**
最初のコミット：[`Initial release of BlueChat static web app.`](https://github.com/d51youkun/d51youkun.github.io/commit/af05ce637de73916a1f8836674c02e3764e1e86d)

以下は GitHub の公開コミット履歴をもとにした主な出来事です。日付はリリース・修正コミットの日付を示し、障害の発生時刻や復旧完了時刻まですべてを記録したものではありません。

| 日付 | 出来事・大きな不具合と対応 |
|---|---|
| 2026/06/29 15:23 | **BlueChat 誕生。** 初期の静的Webチャットを公開。 |
| 2026/06/30 | [v2](https://github.com/d51youkun/d51youkun.github.io/commit/69f7faf) 公開。通知、着信、通話、同期、スタンプなどの機能を拡張。 |
| 2026/07/01 | v4〜v8。クラウド復元・オンライン表示・テーマ追加。重複した処理による[白画面](https://github.com/d51youkun/d51youkun.github.io/commit/0f4da8e)、[会話履歴の消失](https://github.com/d51youkun/d51youkun.github.io/commit/9b17a9b)、QR友だち追加の失敗を修正。 |
| 2026/07/02 | **[BlueChatX へリブランド](https://github.com/d51youkun/d51youkun.github.io/commit/db9d787)**。複数端末引き継ぎや同期の改善、ダーク画面で入力文字が見えない問題を修正。 |
| 2026/07/13 | 音声・映像通話の即切断、QRペアリング、アイコンの同期、通知が何度も届く問題を集中的に改善。複数端末アカウント同期・投稿共有を拡張。 |
| 2026/07/13〜15 | 投稿・動画アップロードで画面が停止する問題が続き、[安定版 v22 に戻す](https://github.com/d51youkun/d51youkun.github.io/commit/cddec48)対応を実施。その後投稿の復元、動画処理、配信速度を段階的に改善。 |
| 2026/07/16〜24 | 起動時の黒画面や初期化エラー、失われたデータの復元に対応。[v34](https://github.com/d51youkun/d51youkun.github.io/commit/1743990) で重複定義による構文エラーを修正。 |
| 2026/07/24〜25 | [Cloudflare へ移行](https://github.com/d51youkun/d51youkun.github.io/commit/b69c5f5)。旧URLからの移動・ユーザーデータ復元、同期とメディア送信の安定化。 |
| 2026/08/09〜22 | 同期先の接続問題とアカウント復元を改善。[BlueVoom化](https://github.com/d51youkun/d51youkun.github.io/commit/90d8e4b) と複数端末向けUIを更新。 |
| 2026/09/22 | **[BlueTalk バックエンドをCloudflare KVで再構築](https://github.com/d51youkun/d51youkun.github.io/commit/d12b761)**。既存の通話サービス・メディア送信と連携。 |
| 2026/09/24 | [Cloudflare Pages ミラー公開](https://github.com/d51youkun/d51youkun.github.io/commit/f2e0ee4)。ダークテーマの標準化、音声・映像通話の改善、GitHub Actions によるデプロイ運用。 |
| 2026/09/25 | [大容量メディア](https://github.com/d51youkun/d51youkun.github.io/commit/2c231c7)、分割転送、グループトーク、Keepメモを追加。管理画面が真っ白になる問題・重複スクリプト・アップロード停止を修正。 |
| 2026/09/26〜29 | 通話が接続できない・二重起動する問題に対応。動作確認済みの版へ一度戻してから速度改善。KV通信の再試行、キャッシュ、管理画面UIの改善を実施。 |
| 2026/09/30〜10/01 | トーク履歴の端末内キャッシュと外観設定を追加。 |
| 2026/12/13 | v3.93〜3.98。メッセージ保存のD1対応、認証の強化。HTMLが途切れる問題とログイン直後に戻される問題を修正。 |
| 2026/12/14 | v3.99.0〜3.99.23。7文字制限、メッセージ送信時の認証エラー、ログイン保持、顔認証・パスキーUIなどを改善。Liquid Glass風UIを導入。 |
| 2026/12/15〜16 | KV上限に伴う書き込みの負荷を減らし、D1対応とメディア保存を拡張。Voom表示、パスワード・顔ログイン、セッション保持の問題を修正。 |
| 2026/12/18 | [v3.99.36](https://github.com/d51youkun/d51youkun.github.io/commit/67b122b) — トーク画面が開かない問題を修正。 |
| 2026/12/29 | [v3.100.0](https://github.com/d51youkun/d51youkun.github.io/commit/c4cf79e) — iPad版2カラムとガラス調UIを導入。 |
| 2026/12/29 | v3.101.0 — BlueTalkの名称に統一。iPad・スマートフォンの画面HTMLを再構築し、青基調のダークUIに改良。 |
| 2026/12/29 | **v3.101.2** — iPad・スマホのタブ表示を修正。 |
| 2026/12/29 | **v3.101.1** — 画面全体にLiquid Glassの統一感を追加。 |

詳しい開発履歴は [GitHub コミット一覧](https://github.com/d51youkun/d51youkun.github.io/commits/main/) を参照してください。

## 構成・メンテナンス

| ファイル・サービス | 役割 |
|---|---|
| `app_pro.html` | 現行トーク画面のHTML、レスポンシブCSS、検索UIのソース |
| `sync_native_ui.py` | HTMLから本番Workerの画面テンプレートを生成 |
| `worker.js` | Cloudflare Workers用の本番サーバー。アプリ配信、通信、認証と既存機能 |
| `wrangler-bluetalk.toml` | 本体Workerのデプロイ設定 |
| Cloudflare KV / D1 / メディア保存先 | 既存のアカウント・投稿・会話等を保存 |
| GitHub Actions | mainブランチの更新から本体とPagesミラーをデプロイ |

HTMLの再構築では画面の要素をサーバー側で配信する時点で置き換え、既存の機能スクリプトとAPIは引き続き利用します。画面だけの変更では本番のストレージを初期化・削除・再作成しません。

### HTML を編集する場合

```bash
python3 sync_native_ui.py
python3 sync_native_ui.py --check
node --input-type=module --check < worker.js
```

`app_pro.html` を編集したら上記を実行し、HTMLとWorkerを同じコミットに含めます。mainへのpush後、[Deploy BlueTalk](https://github.com/d51youkun/d51youkun.github.io/actions/workflows/deploy-bluetalk.yml) の成功を確認してください。

## 旧バージョン

BlueTalk の歴史を残すため、旧サービスのURLを掲載します。現行版の利用を推奨します（旧版の稼働状況・データ互換性は保証しません）。

- BlueChat 初期：<https://bluechat.by-youhei.workers.dev>
- BlueChat 6/30版：<https://bluechat-6-30.by-youhei.workers.dev>
- BlueChatX：<https://bluechatx.by-youhei.workers.dev>
