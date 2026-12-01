# SkyWay版の設定項目

トークン発行サーバー（PHP版・Vercel版・Cloudflare版）の設定を説明します。
PHP版は`.env`というテキストファイルから、Vercel版はVercelのプロジェクトの環境変数から、Cloudflare版はWorkerの変数とシークレットから、同じ名前の設定を読みます。

## 項目

| 名前                          | 必須 | 既定値  | PHP版 | Vercel版 | Cloudflare版 | 内容                                                           |
| ----------------------------- | :--: | ------- | :---: | :------: | :----------: | -------------------------------------------------------------- |
| `SKYWAY_APP_ID`               |  ○   | —       |   ○   |    ○     |      ○       | SkyWayのアプリケーションID                                     |
| `SKYWAY_SECRET`               |  ○   | —       |   ○   |    ○     |      ○       | SkyWayのシークレットキー。トークンの署名に使う                 |
| `ACCESS_CONTROL_ALLOW_ORIGIN` |  ○   | —       |   ○   |    ○     |      ○       | トークンの発行を受けるAxeのOrigin。カンマ区切りで複数書ける    |
| `SKYWAY_UDONARIUM_LOBBY_SIZE` |      | `3`     |   ○   |    ○     |      ○       | ロビーの数（1以上の整数）                                      |
| `SKYWAY_TOKEN_TTL_SECONDS`    |      | `86400` |       |    ○     |      ○       | 発行するトークンの有効期間（秒）。`60`（1分）〜`604800`（7日） |

PHP版のトークンの有効期間は、24時間で変えられません。

### `ACCESS_CONTROL_ALLOW_ORIGIN`

Axeを配信しているページのOriginを書きます（→ [AxeのOriginを確かめる](/guide/prepare#axeのoriginを確かめる)）。

```text
https://axe.example.com
https://axe.example.com,https://www.axe.example.com
```

- スキーム（`https://`）・ホスト名・ポートがすべて一致したときだけ通します。
- 空にすると、どのOriginからのトークンの発行も断ります。
- `*`と書くと、すべてのOriginを許可します。試すときだけにしてください。ほかのサイトに置かれたAxeからも、あなたのSkyWayのアプリケーションが使えてしまい、その利用量はあなたのFreeプランに数えられます。
- PHP版では、末尾に`/`を付けないでください。PHP版は、ここに書いた文字列をそのままブラウザに返すので、`/`が付いているとブラウザが「Originが違う」と判断して通信を止めます。Vercel版は、パスや末尾の`/`の違いを見ません。

### `SKYWAY_UDONARIUM_LOBBY_SIZE`

ロビー（部屋の一覧を見るためのチャンネル）の数です。
同時にロビーにいる人が数百人を超えるときに増やします。
同じSkyWayのアプリケーションを使うトークン発行サーバーどうしでは、同じ値にそろえてください（→ [ロビーの数](/skyway/#ロビーの数)）。

### `SKYWAY_TOKEN_TTL_SECONDS`（Vercel版とCloudflare版）

トークンの有効期間です。
Axeは部屋に入るときにトークンを受け取り、そのあいだSkyWayにつながり続けます。
既定の24時間で困ることは、ほとんどありません。
短くすると、漏れたトークンが使える時間を縮められます。
範囲の外の値や、数字でない値を入れると、すべてのリクエストに`CONFIG_INVALID`を返します。

## PHP版の`.env`

### 書きかた

`.env`には、`名前=値`を1行に1つ書きます。
`#`で始まる行は、説明（コメント）です。

```dotenv
# SkyWayのアプリケーションID
SKYWAY_APP_ID="..."
```

値は`"`（ダブルクォート）で囲んでください。
囲まない値に`;`が入っていると、`;`から後ろが切り捨てられます。
囲んでおけば、`;`も`#`もそのまま読みます。

### 探す順番

PHP版は、次の順に`.env`を探し、最初に見つかったものを読みます。

1. 環境変数`ENV_PATH`に書かれた場所（`.htaccess`に`SetEnv ENV_PATH /home/user/secret/.env`のように書く）
2. `index.php`と同じフォルダの`.env`
3. `index.php`の1つ上のフォルダの`.env`

どこにも無いときや、必須の値が欠けているときは、すべてのリクエストに`500`を返します。
原因は、PHPのエラーログに出ます。

3番目は、`index.php`をドキュメントルートの直下に置いたときのためのものです。
サブディレクトリやサブドメインに置いたときは、`index.php`の1つ上のフォルダは公開フォルダの中なので、そこに`.env`を置かないでください（→ [`.env`を公開フォルダの外に置く](#env-を公開フォルダの外に置く)）。

### `.env`を公開フォルダの外に置く

公開フォルダの外にファイルを置けるサーバーなら、`.env`を公開フォルダの外に置けます。
`.htaccess`に次の1行を足すと、PHP版は、その場所の`.env`を最初に読みます。

```apache
SetEnv ENV_PATH /home/user/secret/.env
```

- 場所は、公開フォルダ（`public_html`や`www`）の外にします。中に置くと、Webから読めてしまうおそれがあります。
- 書いた場所に`.env`が無いと、`index.php`と同じ場所の`.env`を探し、それも無ければすべてのリクエストに`500`を返します。

::: warning `index.php`の1つ上に置かない
PHP版は、`index.php`と同じ場所に`.env`が無いと、1つ上のフォルダの`.env`も読みます。
けれども、サブディレクトリやサブドメインに置いたときは、1つ上のフォルダは公開フォルダの中です（`public_html/backend/`なら`public_html/`）。
そこには付属の`.htaccess`の守りが届かないので、`.env`を置くと、`https://example.com/.env`のようなURLで誰にでも読まれてしまいます。
公開フォルダの外に置くときは、`ENV_PATH`で場所を書いてください。
:::

### `.htaccess`が断るもの

付属の`.htaccess`は、次のものへのWebからのアクセスを断ります。
`.htaccess`を書き換えるときは、これらが見えるようにならないよう気をつけてください。

- 名前が`.`で始まるファイルとフォルダ（`.env`、`.git`など）。ただし、SSLの証明書の発行に使う`.well-known/`は通す
- `composer.json`、`phpunit.xml`、`Dockerfile`など、開発用のファイル
- `vendor/`、`tests/`、`bin/`、`docs/`などのフォルダ

## Cloudflare版の変数とシークレット

`SKYWAY_APP_ID`と`SKYWAY_SECRET`は、Workerのシークレットとして`npx wrangler secret put`で入れます。
`ACCESS_CONTROL_ALLOW_ORIGIN`は、デプロイのときに`--var`で入れます（→ [Cloudflareに置く](/skyway/cloudflare)）。
`SKYWAY_UDONARIUM_LOBBY_SIZE`と`SKYWAY_TOKEN_TTL_SECONDS`も、シークレットか`--var`で入れられます。

同じWorkerにログインの3つも入れると、部屋のサーバーも受け持ちます（→ [サーバー版の設定項目](/server/configuration)）。
SkyWayの2つを入れずに部屋のサーバーだけを使うと、SkyWayの経路（`/v1/status`、`/v1/skyway/*`、`/v1/skyway2023/*`）は`CONFIG_INVALID`を返します。

## Vercel版の環境変数

環境変数は、Vercelのプロジェクトの**Environment Variables**で足したり変えたりします。
変えたあとは、デプロイし直すまで反映されません（→ [値を変える](#値を変える)）。

部屋のサーバーも同じプロジェクトで動かすときは、[サーバー版の設定項目](/server/configuration)の項目も入れます。
SkyWayの項目を入れずに部屋のサーバーだけを使うと、SkyWayの経路（`/v1/status`、`/v1/skyway/*`、`/v1/skyway2023/*`）は`CONFIG_INVALID`を返します。

### 値を変える

環境変数は、あとから足したり直したりできます。

1. [Vercelのダッシュボード](https://vercel.com/dashboard)で、プロジェクトを開きます。
2. 左のサイドバーの**Environment Variables**を開きます。
3. 直すときは、その変数の行の右の **…** から**Edit**を選び、新しい値を入れて**Save**を押します。
4. 足すときは、変数を足すボタンを押します。「Add Environment Variable」の画面が出るので、**Key**に名前、**Value**に値を入れます。
5. **Type**で、値の種類を選びます。**Secret**は、保存したあと値を画面に出さない種類です。**Config**は、あとから値を見られる種類です。`SKYWAY_SECRET`のような秘密の値は**Secret**にします。
6. **Environments**は最初のままにして、**Save**を押します。

**Secret**にした値は、あとから見られません。
直すときは、新しい値をもう一度入れます。

環境変数を変えても、いま動いているデプロイには反映されません。
変えたあとは、デプロイし直します。

1. 左のサイドバーの**Deployments**を開きます。
2. いちばん上（最新）のデプロイの右の **…** から、**Redeploy**を選びます。古いデプロイからはやり直せないので、いちばん上のものを選びます。
3. 「Redeploy」の画面が出ます。**Choose Environment**は**Production**のままにし、**Use existing Build Cache.** のチェックは外したままにします。
4. **Redeploy**を押します。1〜2分で、新しいデプロイに替わります。

### 独自ドメインで公開する

`*.vercel.app`のURLのままでも使えます。
自分のドメイン（例：`backend.example.com`）で公開したいときは、次のように足します。

1. プロジェクトの**Settings**の**Domains**を開き、**Add Domain**を押します。
2. 使うドメイン（例：`backend.example.com`）を入れて、足します。
3. 画面に、DNSに足すレコードが出ます。`backend.example.com`のようなサブドメインならCNAMEのレコード、`example.com`そのものならAのレコードです。
4. ドメインの管理元（お名前.comなど）のDNSの設定で、画面に出たとおりのレコードを足します。値はプロジェクトごとに違うので、画面に出たものを使います。
5. Vercelの画面で、ドメインの横の表示が設定済みに変われば、使えます。DNSが行きわたるまで、数分から数時間かかることがあります。

足し終えたら、Axeの`backend.url`も新しいURLに書き換えます。

### 手元で動かす

```sh
cd apps/vercel
npm ci
npm run env     # vercel env pull で .env.local を作る
npm start       # vercel dev（http://localhost:3000）
```

`npm run env`は、Vercelのプロジェクトに入れた環境変数を取ってきます。
種類を**Secret**にした値は取ってこられないことがあるので、そのときは`.env.local`に手で書きます。
`.env`と`.env.local`は、Gitに入らないようにしてあります。
