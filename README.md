# うまれた。🌱

> うまれて、つながって、たまにしぬ。

キノコ、カニ、ハトのどれかに生まれて、横に続く世界で知らない誰かと暮らすブラウザゲーム。現在は開発中です。

カニに挟まれたら、泣く。パンおじさんの速報が流れたら、ハトが集まる。留守中も世界は動き続け、次にログインしたら自分が寄せ鍋になっていることも。

## 開発計画

1. [交流できる世界](https://github.com/piyonpiyon05/umareta/milestone/1) — 2人が同じ場所で出会い、言葉を使わずに遊べるところまで。
2. [不在中も続く世界](https://github.com/piyonpiyon05/umareta/milestone/2) — 成長、緊急速報、訃報、転生をつなぐ。
3. [公開準備](https://github.com/piyonpiyon05/umareta/milestone/3) — 実績手帳、記念撮影、スマホ対応と動作検証。

## 技術構成案

Nuxt・Vue・TypeScriptで画面を構築し、PixiJSで生き物と背景を描きます。Node.jsとSocket.IOで世界を同期し、PostgreSQLに生涯と実績を記録する予定です。

## 開発環境

Node.js 22.14.0 と pnpm 10.12.4 で検証。ルートで次のコマンドを実行します。

~~~sh
pnpm install --frozen-lockfile
pnpm typecheck
~~~

pnpm が未導入なら、Node.js 付属の Corepack が使える環境では各コマンドの pnpm を corepack pnpm に置き換えられます。ゲストAPIの起動手順は下記を参照してください。

|場所|役割|
|---|---|
|apps/web|プレイヤーが選べる種族と画面側の処理|
|apps/server|サーバーが受け付ける種族と世界の処理|
|packages/contracts|共通の通信型|
|packages/rules|共有するゲームルール|

ルートの tsconfig.base.json で strict を有効化しています。Windows でシンボリックリンクが作れない環境も考慮し、共有パッケージを実体として配置します。共有ファイルを追加・置換したら pnpm install --force --frozen-lockfile で同期してください。

## 開発資料

[要件定義](docs/design/01-requirements.md) ・ [ゲーム仕様](docs/design/02-game.md) ・ [技術設計](docs/design/03-design.md) ・ [開発計画](docs/planning/backlog.md)

main から作業ブランチを作り、変更後に pnpm typecheck を実行します。PRには対象Issue、確認手順、結果を記載します。画面案の画像は差し替えを考慮してローカルで管理しています。

### 通信データの検証

`pnpm --filter @umareta/contracts test` で誕生、6種類の固有行動、応答のテストを実行します。Node.js の TypeScript 型除去機能を利用します。

サーバーはセッションから取得した個体IDと種族を使って操作を検証します。挟む・菌糸を伸ばす操作には自分以外の対象IDが必要です。距離や生存状態はゲーム進行側で判定します。成功応答の cooldownUntil は UTC、待機中の retryAfterMs はミリ秒です。

## ローカルの PostgreSQL 17

Docker Compose v2 と上記の依存関係を用意し、リポジトリのルートで実行します。

1. 初回だけ `.env.example` を `.env` にコピーします。PowerShell では `Copy-Item .env.example .env` を使います。既存の設定は上書きしないでください。
2. `.env` の POSTGRES_PASSWORD に開発専用の値を設定します。5432 が使用中なら POSTGRES_PORT を変更します。
3. 次の順で起動し、初期テーブルを登録します。

~~~sh
docker compose up -d --wait db
pnpm --filter @umareta/server db:migrate
docker compose exec db psql -U umareta -d umareta -c "\dt public.*"
~~~

接続先は 127.0.0.1、既定ポートは 5432、DB名とユーザー名は umareta です。players、sessions、lives の3テーブルを確認できます。処理済みのSQLは再実行時にスキップされます。停止は `docker compose down`。名前付きボリュームにデータが残るため、初期化後に .env だけを変更してもDBのパスワードは更新されません。

### DBテスト

~~~sh
pnpm --filter @umareta/server test
~~~

組み込みPostgreSQL（PGlite）で空の一時DBに同じマイグレーションを適用します。Dockerと .env は不要で、開発用DBのデータには触れません。生存中の個体はプレイヤーごとに最大1体です。死亡時は died_at と cause を一緒に記録し、転生時は generation を増やします。

SQLと適用順は apps/server/migrations 以下で管理します。既に適用したファイルは保持し、変更時は新しいSQLと meta/_journal.json のエントリを追加します。

## CI

main 宛てのプルリクエストと main への push で GitHub Actions が走ります。ローカルでは依存を導入した後、次の順に確認できます。

~~~sh
pnpm typecheck
pnpm test
pnpm build
~~~

Vitest で Web とサーバーの連携を確認し、続けて通信と組み込みDBのテストを実行します。CIではさらに一時的な PostgreSQL 17 にマイグレーションを適用し、同時生存の拒否と転生を検証します。CI用の接続値はジョブ内でのみ使います。

ビルド対象は現在の Web・サーバーのエントリーモジュールです。出力先は apps/web/dist と apps/server/dist です。ゲーム画面の起動処理は後続の開発で追加します。

## ゲストAPI

DBを起動しマイグレーションを適用後、ルートで `pnpm build`、`pnpm --filter @umareta/server start` の順に実行します。APIは既定で 127.0.0.1:3000 で待ち受けます。

POST /api/session は本文不要です。初回と失効時にゲストを作成し、同じCookieで再訪するとプレイヤーID、名前、直近の生涯、サーバー時刻を返します。不在報告は実装まで null です。ブラウザのCookieを消すと復帰できません。Cookieは発行から30日間有効です。

Origin は既定で http://127.0.0.1:3000 と完全一致する必要があります。公開時は同一サイトのリバースプロキシを経由し、APP_ORIGIN に公開HTTPSオリジンを末尾スラッシュなしで設定します。HTTPはローカル開発時のみ使用できます。
