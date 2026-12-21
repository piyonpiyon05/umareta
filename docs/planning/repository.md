# うまれた。｜リポジトリ構成と開発の進め方

リポジトリ名は umareta を推奨。Vue の画面とゲームサーバー、型、ゲームルールを同じリポジトリで管理する。例えば「挟む」の距離変更と表示、境界テストを1つのPRでレビューできる。

## 目標の配置

~~~text
umareta/
  README.md                 作品紹介、遊び方、デモ、構成図、開発手順
  .github/
    workflows/ci.yml        型・単体・DB・ビルド・E2Eの検査
    ISSUE_TEMPLATE/         不具合と機能追加のテンプレート
    pull_request_template.md
  apps/
    web/                    Nuxt、Vue、Pinia、PixiJS
      app/                  画面、メニュー、状態、描画、通信クライアント
      public/               配信用画像、音声
    server/                 Node.js、HTTP、Socket.IO
      src/                  api、realtime、world、db
      migrations/           Drizzleの変更履歴
  packages/
    contracts/              通信型とZodスキーマ
    rules/                  種族、距離、成長、イベント、実績
  assets/source/            編集用原画、音源、制作記録
  tests/e2e/                Playwright
  docs/
    design/                 設計書3冊と参照PNGを同じ階層に配置
    planning/               この計画とIssue原稿
  compose.yaml              開発用PostgreSQL
  .env.example              変数名とダミー値のみ
  .gitignore
  package.json
  pnpm-workspace.yaml
  pnpm-lock.yaml
  tsconfig.base.json
~~~

現時点では構成案とIssue原稿のみ。既存の直下の設計書・画像の移設はUM-01で行う。設計書内の相対リンクを維持し、旧画面2枚は design/archive に分ける。移設後に元の参照を検査する。大きな編集用素材はサイズ・権利を確認してから管理対象にする。

## 依存関係

web と server は contracts と rules を参照できる。共有パッケージはアプリやDBに依存しない。サーバーで状態を確定し、クライアントで演出する。単体テストは対象コードと同じパッケージに置く。Webとサーバーをまたぐテストだけを tests/e2e に置く。

## 最短のデモ

1. UM-01 のあと UM-02・03・04・08 を進める。
2. UM-05〜07 で選択した個体を保存し、UM-09〜12 で2人が同じ画面に入れるようにする。
3. UM-13・14 でカニが相手を挟み、相手が泣く。ここで最初の操作動画を撮る。
4. UM-15・16 を終えて3種族の試遊へ。次に不在中も進む世界と公開準備へ進む。

## GitHubでの運用案

- main を動作確認済みの状態に保つ。ブランチ例は feat/um-14-crab-actions。1 Issueを1 PRの目安とする。
- [Issue一覧](backlog.md)のUM番号は計画ID。GitHubの採番とは独立。登録時はタイトルに残し、PR本文の Closes #番号 には実際のIssue番号を使う。
- Milestoneは M1 交流できる世界、M2 不在中も続く世界、M3 公開準備。ラベルは原稿の担当領域を使う。ボードは Backlog → Ready → In progress → Review → Done。先行Issueの完了後にReadyへ移す。
- PRには目的、関連要件、確認手順、結果、画面変更時の画像を添える。変更に合わせて仕様書も更新する。関連テストとCIが成功し、個別の完了条件を満たしたらDone。
- .env、鍵、DB実体、依存フォルダ、ビルド出力、テスト録画はコミット対象外。リポジトリの公開・本番配信は別途判断する。
