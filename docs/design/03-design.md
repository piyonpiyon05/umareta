# うまれた。｜技術設計書

初版 0.1　／　[要件定義書](01-requirements.md)　・　[ゲーム仕様書](02-game.md)

Vue・TypeScriptを軸にした実装案。初期の同時30接続を想定し、1つの世界を1プロセスが進める。本文は実装方針。動作・性能の検証は開発時に行う。

## 1　構成と責務

~~~text
ブラウザ
  Nuxt / Vue 3 / TypeScript     画面、ニュース、設定、手帳
  Pinia                         自分、選択中のUI、接続状態
  PixiJS                        地形、生き物、カメラ、演出
     │ 同一オリジン
     ├─ /api/*      HTTP        初期データ、一覧、永続操作
     └─ /socket.io  Socket.IO   移動、交流、状態差分
                ↓
  Node.js + TypeScript 常駐サーバー
  世界時計 → ルール判定 → DB確定 → 通知
                ↓
  PostgreSQL / Drizzle ORM
~~~

フロントはNuxtの静的ビルドを配信し、ゲーム部分だけブラウザで初期化。APIとSocket.IOは同じ常駐サーバーでセッションとルールを共有する。ロビー・種族選択まで軽く読み込み、PixiJSは入場時に遅延読込。初版ではRedisと外部認証を保留する。

|配置案|中身|
|---|---|
|apps/web|画面、メニュー、Canvas、タッチ操作、写真出力|
|apps/server|HTTP、接続、世界の進行、永続化、定期処理|
|packages/contracts|Zodによる入出力形式とTypeScript型、エラーコード|
|packages/rules|種族定義、距離、成長、危険判定、実績条件、調整値|
|assets/source|レイヤー別の原画・音・制作情報。配信用素材と分離|

## 2　フロントエンド　R01〜04・09〜11

**画面構造**　RootViewが初期応答から選択・生存・不在報告・死亡を切り替える。PlayViewはHeader、AlertBar、WorldCanvas、MiniMap、NewsFeed、BottomMenuで構成。開くパネルは1つ。死亡通知を受けたら入力を止め、直前のパネルを閉じる。写真だけはメモリ上に残し、死亡画面から一時プレビューを再表示できる。

- Vueは文字、ボタン、表、フォーカスを担当。動く座標はPixiJS側の個体ID別マップに保持。毎フレーム全個体をVueで更新しない。
- 背景は空・遠景・地面・前景を分離。地面の継ぎ目に同じ高さの端を用意し、カメラをまたぐ個体は最短距離で補間する。
- 各種族の通常、泣く、喜ぶ、震える、寝る、固有行動2種、死亡用立ち絵を準備。共通の泡・花・発光は別レイヤー。既存のPNGは構図の見本で、実装時は個別素材の制作が必要。
- 操作パネルはDOMで実装。入力欄で移動キーを奪わず、閉じたら起点にフォーカスを戻す。速報は読み上げ対象とし、通常ニュースの連続読み上げは避ける。
- 撮影用に同一オリジンの素材で専用描画を行い、CanvasからPNGを作る。全画面のキャプチャは使わない。ファイル共有の可否を確認し、使えなければ保存。共有キャンセルは通常終了として扱う。

## 3　データモデル

IDはUUID、時刻はUTC、表示時のみ端末時刻に変換。各行の主な属性と整合条件を示す。

|テーブル|主な列|制約・用途|
|---|---|---|
|players|id, nickname, settings, last_seen_at, report_cursor|ブラウザをまたがないゲストの主体。転生後も同一|
|sessions|id, player_id, token_digest, expires_at|失効可能なゲストセッション。生トークンをDBに残さない|
|lives|id, player_id, generation, species, born_at, died_at, cause, x, bonus_cm, action_until, cooldowns|player_idとgenerationの組を一意にし、died_atが空の行は各人最大1つ|
|bonds|life_a, life_b, created_at|小さいIDを先頭にして組を一意化。死亡時に削除|
|world_events|id, slot, kind, x, starts_at, resolves_at, ends_at, resolved_at|slot一意。パン・雨の終了と判定時刻を区別|
|event_results|event_id, life_id, result|組を一意にして重複判定を防止|
|news|id, seq, kind, life_id, event_id, x, payload, created_at, dedup_key|seqは順序用、dedup_key一意。表示名・死因は当時の値|
|prayers|death_life_id, player_id, created_at|組を一意にして同一人物の再送を吸収|
|achievements|player_id, code, unlocked_at, life_id|player_idとcodeで一意。定義はゲーム仕様の01〜20|
|visits|player_id, event_id|現場主義の異なる3件を数える|
|activity|seq, recipient_id, actor_id, life_id, kind, at, payload|休眠者に必要な近隣通知・成長差分だけを記録|
|reports|id, player_id, life_id, from_seq, to_seq, snapshot, acknowledged_at|同じ未確認報告を再表示。確認時にカーソルを進める|
|commands|player_id, request_id, result, created_at|同じ変更要求には保存済みの応答を返す|

ニュースはseq降順、activityはrecipient_idとseq、未処理イベントはresolves_at、生涯はplayer_idとgenerationに索引を置く。生存位置、休眠、接続は別概念。最終タブの切断でのみ休眠にし、位置と時刻を保存する。

## 4　HTTPとリアルタイム通信

認証はゲスト用のランダムなセッションをHttpOnly・Secure・SameSite付きCookieで保持。HTTPの変更操作と接続時にOriginと本人を確認する。依頼の本文に含まれる所有者IDや達成判定は信用しない。変更要求には一意のrequestIdを付ける。

|HTTP|処理|
|---|---|
|POST /api/session|ゲスト作成または再開。状態、前世ID、サーバー時刻、未確認報告を返す|
|POST /api/lives|speciesとpreviousLifeIdを検証し、誕生または転生。初回は前世IDをnullにする|
|GET /api/me|現在または直近の個体、設定、黙祷数、解除済み実績|
|PATCH /api/me|名前・音量・動きの軽減を保存|
|GET /api/news?before=seq|最新50件までを取得|
|POST /api/deaths/:lifeId/prayers|対象死亡を検証し、黙祷後の合計を返す|
|POST /api/reports/:id/ack|本人の報告だけを確認済みにする|
|POST /api/events/:id/visit|開催中の現場を取得し、訪問を一度だけ記録|

|Socket.IO|方向|データ|
|---|---|---|
|world:join / view:set|端末 → サーバー|カメラ中心、表示幅。本人位置とは別に扱う|
|move:input|端末 → サーバー|lifeId、連番、方向−1/0/1。絶対位置はサーバーが算出|
|action:use / bond:reply|端末 → サーバー|requestId、lifeId、行動コード、対象IDまたは招待IDと返答|
|chat:send|端末 → サーバー|requestId、lifeId、種別と許可済みコード|
|world:snapshot / world:delta|サーバー → 端末|tick、範囲内の個体、効果、退出ID。全量と差分を区別|
|event:started / event:ended / news:new|サーバー → 全員|領域外でも速報とニュースを通知|
|life:died / achievement:unlocked / bond:invite|サーバー → 本人|対象IDと確定内容。複数タブにも配信|

行動例は次の通り。対象は画面で選ぶ。候補が1体の場合は自動選択する。

~~~json
{"requestId":"34ec2063-188a-445e-888e-640aabed246a","lifeId":"4db43918-f2db-40f3-82c0-a6508bc61efd","action":"pinch","targetId":"3a524d60-2065-458c-8b2d-66f047c49b92"}
~~~

成功時はrequestId、ok、再使用可能時刻を返す。失敗時は理由を返し、OUT_OF_RANGEは「ここからは届かない。」、COOLDOWNは残り秒数、LIFE_ENDEDは死亡画面への再同期に変換。名前は書記素単位で検証し、制御文字と改行を拒否。表示は文字列として扱う。

## 5　世界の更新と障害復旧　R05〜08・12

1. **移動**　毎秒20回、サーバーが速度と経過時間から位置を計算。入力が500ms来なければ停止する。押下中は毎秒5回再送。100msごとに表示範囲と両端300の差分を配信し、画面側で補間。位置を5秒ごと、切断時、危険判定前に保存する。
2. **イベント**　DBの時刻を基準に10分単位の枠を作る。開始時に種類・場所を保存。期限が来たらイベント行をロックし、休眠を含む対象の生存状態、範囲、猶予、回避を順に確認する。対象位置はその時点のサーバー座標を使う。
3. **死亡確定**　同一トランザクションで結果を記録し、生存中の行だけを更新、菌糸を削除、訃報を登録する。重複防止キーは death/生涯ID。コミット後に死亡と訃報を配信する。転生は別の処理で本人の行をロックし、直近の前世が一致するときだけ受理する。
4. **不在中**　大きさは初期値＋経過時間×成長率＋雨ボーナスで計算。死亡時刻を上限とする。24時間実績は定期処理と死亡確定時に照合。ログイン時は死亡を先に確認し、報告は確定した区間で保存。再送時に同じ期間を加算しない。
5. **復帰**　切断中は操作を止める。再接続時は自分、周辺、ニュース、進行中イベントを再取得し、IDで重複を除く。古い移動や鳴き声は再送しない。別タブで操作した場合は最新タブに操作権を移す。
6. **サーバー再起動**　保存済みの世界から復元。停止中に新たに始まるはずだった抽選は飛ばす。停止中に予告が切れた危険は復帰後に60秒再予告し、処理済みの結果は再実行しない。休眠者の通常の危険とサービス停止を区別する。直前の移動は最大約5秒巻き戻り得る。

## 6　実装前の確認とリリース試験

|対象|方法|合格例|
|---|---|---|
|R01・08・12|DB統合試験で誕生と転生を同時送信|生存中は1体、世代が1だけ増える|
|R02・03|Vitestで距離、速度、待ち時間、菌糸上限を検証|5990と10の距離は20。待ち時間ちょうどで再使用可能|
|R04・05|Playwrightで独立した2ブラウザを操作|相手の鳴き声・挟む演出を確認。速報で視点だけ移動|
|R06〜08|テスト用時計と固定抽選で予告、回避、不在死を再現|範囲内で休眠したカニが寄せ鍋に。死亡処理を2回走らせても訃報は1件|
|R07・09|再読込、報告の二重確認、転生を反復|未確認報告を維持。実績3件なら15%。24時間達成も保存|
|R10・11|PCとスマホ実機で保存、共有キャンセル、設定復元|PNGに他人の名前やUIが入らず、音量0が維持される|
|R12|処理中に通信切断、プロセス再起動、DBバックアップ復元|確定済みの死亡・実績・黙祷数を復元できる|

GitHub Actionsで型検査、単体試験、PostgreSQL統合試験、ビルド、主要動線のE2Eを順に実施。ステージングで負荷と端末差を確認してから公開。固定抽選と時刻変更はテスト環境内だけで使う。

運用では接続数、処理遅延、再接続率、未処理イベント数、DBエラーを記録。セッション値・投稿用画像・名前はログに残さない。日次バックアップと復元手順を用意する。ホスティング先・月額予算・保存期間・公開名の通報対応は公開前に決める。

**拡張時**　種族定義には移動方式、行動コード、画像キー、鳴き声をまとめる。追加時は種族ごとのイベントと実績のテストも追加する。同時接続の増加で更新が遅れる場合は領域の分割と同期頻度を先に計測し、複数プロセス化の段階で配信基盤を再検討する。
