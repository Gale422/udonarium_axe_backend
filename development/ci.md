# テスト・CI・リリース

このページでは、GitHub Actionsで何を確かめているか、リリースがどう作られるかを説明します。

## CIのジョブ

`main`へのPull Requestで、`.github/workflows/ci.yml`が走ります。
変更したアプリに関わらず、毎回すべてのジョブを流します。

| ジョブ              | 内容                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PHP 8.3 / 8.4 / 8.5 | PHP-CS-Fixer、PHPStan、PHPUnit（カバレッジ付き）。8.5のカバレッジをCodecovへ送る                                                                                              |
| PHP 8.6             | PHPStan、PHPUnit（カバレッジなし）。カバレッジを取るpcovとPHP-CS-Fixerが、まだ8.6に対応していないため                                                                         |
| Vercel              | 共有のコードの写しが正本と同じかの確認、lint、整形の確認、型検査、素のNodeで読めるかの確認（`check:esm`）、テスト（Redisのサービスを立てて、カバレッジ100%）、Codecovへの送信 |
| Cloudflare          | workerdが1つだけかの確認、共有のコードの写しがVercel版と同じかの確認、lint、整形の確認、型検査、テスト（カバレッジ100%）、Codecovへの送信                                     |
| Docs                | 見出しへのリンクが切れていないかの確認（`docs:check`）、文書のビルド                                                                                                          |
| Update script       | Deployボタンで作ったリポジトリの更新（`scripts/update/`）を、一時的なgitのリポジトリで動かすテスト                                                                            |

`main`のルールセットでは、Pull Requestを通すことと、`ci.yml`のすべてのジョブが通ることを求めています。
必須のチェックにするジョブは、どのPull Requestでも走るようにします。
`paths`で絞ったワークフローのジョブを必須にすると、そのジョブが走らなかったPull Requestは、待ちのままでマージできなくなります。

## mainに入ったとき

`main`へのpushで、`.github/workflows/release.yml`が走ります。
Pull Requestでは走らないので、Pull Requestのチェックにはこれらのジョブが出ません。

| ジョブ  | 内容                                                                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI      | `ci.yml`のジョブを、`main`でもう一度流す                                                                                                                                                                  |
| Release | CIが通ったら、リリースを作る（→ [リリース](#リリース)）                                                                                                                                                   |
| Deploy  | リリースが出たときだけ、そのタグで、`deploy.yml`がCloudflare版とVercel版をデプロイする（→ [自分のリポジトリから自動でデプロイする](https://xelltis.github.io/udonarium_axe_backend/operate/auto-deploy)） |

リリースにならないpush（文書、CI、依存の更新だけのもの）では、デプロイしません。
いくつかまとめて`main`に入れても、デプロイは次のリリースのときの1回で済みます。

文書は、`.github/workflows/docs.yml`が別に公開します（→ [文書の公開](docs.md#公開)）。

## カバレッジ

- PHP版：`src/`のカバレッジをCodecovへ送ります。
- Vercel版とCloudflare版：行・分岐・関数・文のすべてで100%を求め、下回ると`npm test`が失敗します。
- Codecovでは、アプリごとにフラグ（`php`、`vercel`、`cloudflare`）を分けています。1つのアプリだけを変えたPull Requestでも、ほかのアプリの値を引き継ぎます。
- Pull Requestで変えた行（パッチ）には、100%のカバレッジを求めます。

## テストの書きかた

Vercel版とCloudflare版のテストは、テストのファイルごとに環境を分けずに流します（`isolate: false`）。
Vitestの手引きで速いとされるやりかたで、同じworkerで走るファイルは、読み込んだモジュールを共有します。
Vercel版は、手引きでいちばん速いとされるスレッドで流します（`pool: 'threads'`）。
Cloudflare版は`@cloudflare/vitest-plugin`の仕組みで流れ、同じworkerのファイルは、Durable ObjectsやR2のストレージも共有します。
そのため、テストは次のことを守ります。

- ほかのファイルが残した状態に頼りません。Cloudflare版では、部屋やアカウントもファイルをまたいで残ります。
- テストで開いたもの（サーバー、Redisの接続など）は、そのファイルの終わりに閉じます。Vercel版では、`test/cleanup.ts`の`closeWhenDone`に閉じる関数を渡すと、`test/setup.ts`がファイルの終わりに呼びます。共有のテストのハーネス（`test/harness.ts`）も、こうして部屋のサーバーをファイルごとに立て直します。
- モジュールを`vi.mock`で差し替えません。ほかのファイルが先に読み込んだモジュールは、差し替えても効かないためです。差し替えたいもの（環境変数、外のサービスのSDKなど）は、引数で渡せるようにします。
- spy（`vi.spyOn`）は、テストのたびに元に戻ります（`restoreMocks: true`）。Vercel版では、`vi.stubEnv`で置いた環境変数も戻ります（`unstubEnvs: true`）。
- フェイクタイマーを使ったファイルは、`afterEach`で`vi.useRealTimers()`に戻します。

ファイルの順番に頼るテストがないかは、順番を混ぜて流すと分かります。
workerを1つにすると、すべてのファイルが同じ状態を共有するので、いちばん厳しく確かめられます。

```sh
npx vitest run --sequence.shuffle.files --sequence.seed=<数>
npx vitest run --sequence.shuffle.files --sequence.seed=<数> --maxWorkers=1
```

## 部屋のサーバーの行と待ち時間を測る

Cloudflare版の部屋の置き場所や同期を変えるときは、変える前とあとで、SQLiteが読み書きした行の数と、部屋にいる人の待ち時間を比べます。
どちらも`apps/cloudflare`で手で走らせるもので、CIでは走らせません。
時間はマシンによって変わるので、変える前とあとは同じマシンで走らせます。

| コマンド          | 測るもの                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run rows`    | 部屋の置き場所（`RoomStore`）が、読み込み・1時間の遊び・入室・起き直し・見回りで読み書きする行と、かかる時間。4時間の卓での量と、無料のプランで1日に遊べる卓の数も出す |
| `npm run latency` | `wrangler dev`を立ち上げ、WebSocketで部屋に入った人が待つ時間を測る（読み込み、移動のp50とp99、15秒あけたあとの移動、ダイス、入室）                                    |

部屋は`test/rows/room-model.ts`が、Udonariumで保存したzipを読み込んだときと同じように、キャラクター・カード・チャット・メモなどを親から順に並べて作ります。
大きさは`small`（約2,000オブジェクト）・`session`（約1.4万。2026年10月26日に本番で測った卓に近い）・`max`（約20万）の3つです。

- `npm run rows`は、`ROWS_SCALES`（既定は`small,session`）、`ROWS_REPEAT`（時間を測る回数。既定は3）、`ROWS_ALARMS_PER_HOUR`（見回りのアラームの1時間あたりの回数。既定は本番で測った12）、`ROWS_PAGE_KIB`（試すページの大きさ）で変えられます。
- `npm run latency`は、`LATENCY_SCALES`（既定は`small,session`）と`LATENCY_RUNS`（既定は5）で変えられます。ポート8799と`.wrangler/latency-state`を使うので、`npm run dev`を止めずに走らせられます。

## リリース

`main`にpushされ、CIが通ると、`release.yml`の`Release`のジョブがリリースを作ります。

1. PHP版の配布用zipを作ります。zipの直下に`apps/php`の中身が来るので、展開すればそのままドキュメントルートになります。
2. [semantic-release](https://semantic-release.gitbook.io/)が、前のリリースからのコミットメッセージを読み、次の版を決めます（`fix`ならパッチ、`feat`ならマイナー、`BREAKING CHANGE`ならメジャー）。
3. `CHANGELOG.md`を書き足し、GitHubのリリースを作って、zipを`udonarium-axe-backend-<版>.zip`として添付します。
4. `CHANGELOG.md`を更新するコミットを`main`に積みます。

zipは、semantic-releaseが`CHANGELOG.md`を書き足す前に作ります。
そのため、zipの中の`CHANGELOG.md`には、その版の変更はまだ載っていません。
その版の変更は、GitHubのリリースノートで見ます。

版はリポジトリ全体で1つです。
Vercel版とCloudflare版は、それぞれの方法でデプロイするので、zipには入りません。

## Deployボタンで置いた人の更新

Deployボタンは、`apps/cloudflare`か`apps/vercel`の中身だけを、置く人の新しいリポジトリの直下に複製します。
そのリポジトリを新しい版にするしくみを、`scripts/update/`に置いています（置く人向けの手順は[新しい版にする](https://xelltis.github.io/udonarium_axe_backend/operate/update)）。

| ファイル                | 役目                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `workflow.yml`          | 置く人が自分のリポジトリに`.github/workflows/update.yml`として1回だけ入れるワークフロー。手順のページが、このファイルをそのまま載せる |
| `update.sh`             | 取り込む版のタグから取り出して動かす。アプリのディレクトリの中身で入れ替え、既定のブランチにpushする                                  |
| `carry-wrangler.mjs`    | Cloudflare版で、置く人の`wrangler.jsonc`の値を新しい版に引き継ぐ                                                                      |
| `update.test.mjs`       | ワークフローの`run:`と上の2つのテスト。`npm run test:update`で動かす                                                                  |
| `make-test-upstream.sh` | 実物で確かめるための、テスト用の上流のリポジトリを作る（下の「更新のしくみを実物で確かめる」）                                        |

- ワークフローは、取り込む版の`update.sh`を動かします。手順を変えるときは`update.sh`を直せば、置く人がワークフローを入れ直さなくても、次の版から新しい手順で動きます。
- `workflow.yml`は、置く人が写したあとは直せません。変えると、置く人に入れ直してもらうことになるので、変えるときはリリースノートの「この版にするとき」に書きます。版の番号のように、あとで変わるものを文言に入れません。
- 取り込めるのは、`scripts/update/update.sh`が入っている版だけです。このしくみを足すコミットは、リリースが出るように`feat`にします。
- 置く人が何を変えたかは、基準と比べて決めます。基準は、前に取り込んだ版（`.github/udonarium-axe-backend-version`に書いてある。無ければ更新のコミットの本文から読む）のタグです。初めての更新では、上流の履歴の中から、リポジトリの最初のコミットと`apps/<アプリ>`の中身が同じコミットを探して基準にします。見つからなければ、Pull Requestの道に回します。
- 置く人が足しただけのファイルは残します。Pull Requestの道で作るブランチは、すでにあれば上書きしません。
- `carry-wrangler.mjs`は、`apps/cloudflare/wrangler.jsonc`の書きかた（字下げ、`"vars"`の並べかた）に頼って値の行だけを書き換えます。`wrangler.jsonc`の形を変えたら、テストを流して確かめます。
- `vars`の値は、ボタンの画面で置く人が入れるものなので、いつも置く人の値を引き継ぎます。`vars`の既定値を変えても、置いてあるサーバーには届きません。届けたいときは、リリースノートの「この版にするとき」に、手で直す手順を書きます。レート制限は、置く人が変えていなければ新しい版の数になります。
- Durable Objectのクラスを足す版（`migrations`に`tag`を足す版）は、Cloudflare版で前の版に戻せなくなります。その版のリリースノートの「この版にするとき」に、戻せないことを書きます。
- 更新のコミットの作者は、ワークフローを動かした人にしています。VercelのHobbyは、非公開のリポジトリで、チームの持ち主でない作者のコミットをデプロイしないためです。

### 更新のしくみを実物で確かめる

テストは、gitの動きまでしか確かめません。
GitHub Actionsの権限、Cloudflareのビルド、Vercelのデプロイは、実物で確かめます。
`workflow.yml`か`update.sh`の、pushやPull Requestに関わるところを変えたときと、CloudflareやVercelの側の決まりが変わったと分かったときに行います。

リリースの前でも確かめられるように、テスト用の上流を作って、そこから取り込ませます。
ワークフローは、Actionsの変数`AXE_BACKEND_UPSTREAM`に書いたリポジトリを上流として読みます。

1. テスト用の上流を作ります。自分のアカウントに、公開のリポジトリができます。Deployボタンとワークフローが、ログインせずに読むためです。

   ```sh
   scripts/update/make-test-upstream.sh <自分のアカウント>/axe-backend-update-test
   ```

   `main`はv9.0.0で、v9.1.0とv9.2.0のリリースがあります。`/`の挨拶に版の番号が入るので、デプロイされた版をブラウザで見分けられます。v9.2.0のCloudflare版には、Durable Objectのクラスと`migrations`の`tag`が1つ足してあります。

2. 出てきた2つのDeployボタンのURLを開き、サイトの手順どおりに置きます。値は、手順どおりに作ったものを入れます（ログインを試さないなら、Discordの2つは仮の値で構いません）。リポジトリは非公開のままにします。
3. ボタンが作ったそれぞれのリポジトリに、手順どおり`.github/workflows/update.yml`を足します。
4. それぞれのリポジトリの**Settings**の**Secrets and variables**から**Actions**を開き、**Variables**に`AXE_BACKEND_UPSTREAM`を足して、値を手順1のリポジトリの名前にします。
5. 下の表を、上から順に確かめます。
6. 終わったら、作ったリポジトリ、Worker、R2のバケット、Vercelのプロジェクト、RedisとBlobのストアを消します。

| 確かめること                                                                               | やりかた                                                                | 確かめた日                                                           |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Cloudflareのボタンの画面に出る欄が、手順の表と同じである                                   | ボタンのURLを開いて、欄を見比べる（デプロイはしなくてよい）             | 2026-12-01（コメントにした5つは出ず、ログインの3つだけになった）     |
| 設定を変えずに、ワークフローが既定のブランチへpushできる                                   | 版に`9.1.0`を入れて動かす                                               | 2026-12-01                                                           |
| 更新のコミットの作者が、動かした人になる                                                   | 更新のコミットを見る                                                    | 2026-12-01                                                           |
| Vercel（Hobby、非公開）が、更新のコミットをデプロイする                                    | プロジェクトの**Deployments**と、`/`の挨拶を見る                        | 2026-12-01（CLIでつないだプロジェクト。ボタンで作ったものは、まだ）  |
| Cloudflare（Workers Builds）が、更新のコミットをデプロイする                               | Workerの**Deployments**と、`/`の挨拶を見る                              | 2026-12-01                                                           |
| Cloudflareのボタンが`wrangler.jsonc`に書いたものが、更新のあとも残る                       | 更新の前後で`wrangler.jsonc`を見比べる                                  | 2026-12-01（名前、Origin、バケットの名前）                           |
| 無い版を入れると、日本語の説明で止まる                                                     | 版に`9.9.9`を入れて動かす                                               | 2026-12-01                                                           |
| コードを変えていると、既定のブランチを変えずにブランチを作り、Pull Requestの作りかたを出す | ファイルを1つ足してから動かす                                           | 2026-12-01                                                           |
| Pull Requestの作成を許す設定にすると、Pull Requestができる                                 | 設定を入れて、もう一度動かす                                            | 2026-12-01                                                           |
| Squash mergeしたあとも、前の版を読める                                                     | 上のPull RequestをSquash mergeし、もう一度動かす                        | 2026-12-01                                                           |
| 版の欄を空にすると、最新のリリースを取る                                                   | 空のまま動かす                                                          | 2026-12-01                                                           |
| Cloudflareで、クラスを足した版より前に戻すとどうなるか                                     | `9.2.0`に上げてから`9.1.0`を入れて動かし、Workerの**Deployments**を見る | 2026-12-01（ビルドが失敗し、Workerは新しい版のまま。上げ直すと通る） |

確かめたら、この表の日付を書き換えます。
文書（[新しい版にする](https://xelltis.github.io/udonarium_axe_backend/operate/update)と、置く手順のページ）に書いてあることと違っていたら、文書とスクリプトを直します。

Cloudflareのボタンは、最初のコミット（`source repo import`、作者は`cloudflare[bot]`）の`wrangler.jsonc`に、画面で入れたWorkerの名前、`vars`の値、R2のバケットの名前（`bucket_name`と`preview_bucket_name`）を書き込みます。
ボタンの画面には、`wrangler.jsonc`の`vars`と、`.dev.vars.example`に`NAME=`の形で書いた名前が、入れる欄として出ます。`.dev.vars.example`の名前は、空のままでは進めません。任意の設定は、`.dev.vars.example`ではコメントにしておきます。
R2のバケットの名前の欄には、プロジェクト名を変えても`wrangler.jsonc`の`name`（`udonarium-axe-backend`）が入ったままなので、手順では`<プロジェクト名>-assets`に書き換えてもらいます。

## 依存関係の更新

Dependabotが、毎週次のものの更新を提案します。

| 対象                | 場所                             |
| ------------------- | -------------------------------- |
| composer            | `apps/php`                       |
| npm（ルートの道具） | `/`                              |
| npm                 | `apps/vercel`・`apps/cloudflare` |
| GitHub Actions      | `/`                              |
| Docker              | `apps/php`                       |

Vercel版とCloudflare版は1つの設定にまとめています。
共有のコードが使うパッケージ（hono・valibot・@msgpack/msgpack・bcdice）とPrettierは、両方のアプリの分を1つのPull Requestで上げます。
片方だけ上がると、CIの写しの確認で落ちるためです。
ほかのパッケージは、アプリごとに別のPull Requestになります。

Cloudflare版の`wrangler`は、`@cloudflare/vitest-plugin`と同じworkerdを使う版に合わせて手で上げるので、Dependabotの対象から外しています。
