# Vercelに置く（サーバー版）

サーバー版のAxeで遊ぶための部屋のサーバーを、Vercelに置く手順です。
Cloudflare版と同じ部屋のサーバーが、VercelとRedisとVercel Blobの上で動きます。
かかる時間は、アカウント作りを含めて1時間ほどです。

準備からAxeにつなぐところまでを、このページに順に書いています。
ほかのページを先に読まなくても、上から進めれば置き終わります。

どちらにするか迷ったら、長く安定して置けるCloudflare版をすすめます（→ [どれを置くか](/guide/choose#サーバー版-cloudflare版かvercel版か)）。
Cloudflare版との違いは、[サーバー版のしくみ](/server/#cloudflare版とvercel版の違い)にまとめています。

::: warning VercelのWebSocketはベータです
部屋のサーバーは、VercelのWebSocketを使います。
VercelのWebSocketは、2026年10月の時点でベータです。
:::

::: info Vercelの画面は英語です
Vercelの画面は英語だけです。
このページでは、ボタンやメニューの名前を画面の表示のまま英語で書きます。
:::

## 0. 用意するもの

- 配信しているAxe（開いたときのURLが分かれば足ります）
- メールアドレス（GitHubのアカウントを作るため）
- Discordのアカウント（ログインに使うアプリを作るため。ふだん使っているもので構いません）

Axeをまだ置いていないときは、先に[Axeの利用ガイド](https://xelltis.github.io/udonarium_axe/guide/quickstart)で置き場所を決めてください。

途中で、次の値を入れたり控えたりします。
パソコンの中にメモのファイルを1つ作り、そこに貼り付けながら進めると迷いません。

| 値                     | 手に入れるところ | 使う手順       |
| ---------------------- | ---------------- | -------------- |
| AxeのOrigin            | 手順1            | 手順7          |
| DiscordのClient ID     | 手順4            | 手順7          |
| DiscordのClient Secret | 手順4            | 手順7          |
| `SESSION_SECRET`       | 手順5            | 手順7          |
| 部屋のサーバーのURL    | 手順12           | 手順12、13、14 |

::: warning 秘密の値は人に見せない
DiscordのClient Secretと`SESSION_SECRET`は、秘密の値です。
これらを知られると、あなたのアプリやサーバーになりすまして、トークンを作られるおそれがあります。
チャットやSNS、Issue、スクリーンショットには載せないでください。
控えておくときは、パスワード管理アプリか、自分のパソコンの中のファイルにします。
漏れたかもしれないときは、それぞれの画面で作り直し、サーバーの設定を入れ替えます。
:::

## 1. AxeのOriginを確かめる

部屋のサーバーの`ACCESS_CONTROL_ALLOW_ORIGIN`という設定には、Axeを配信しているページの**Origin**を書きます。
サーバーは、ここに書いたOriginのページから来たリクエストだけを受けます。
ほかのサイトに置かれたAxeから、あなたのサーバーが使われないようにするためです。

Originは、Axeを開いたときにブラウザのアドレスバーに出るURLのうち、`https://`からホスト名（とポート）までの部分です。
パスと、末尾の`/`は含めません。

<OriginAnatomy />

| Axeを開いたときのURL                        | Origin（書く値）             |
| ------------------------------------------- | ---------------------------- |
| `https://axe.example.com/`                  | `https://axe.example.com`    |
| `https://example.com/udonarium/`            | `https://example.com`        |
| `https://yourname.github.io/udonarium_axe/` | `https://yourname.github.io` |

Axeを2つ以上の場所で配信しているときは、カンマで区切って並べます（例：`https://axe.example.com,https://www.axe.example.com`）。
`https://`と`http://`、`www`の有無、ポートの番号が違うと、別のOriginとして扱われます。

自分のAxeのOriginをメモに控えます。
このあとの手順では、`https://axe.example.com`として書きます。
Originは、あとから設定を変えて書き直せます。

## 2. GitHubのアカウントを作る

Deployボタンを押すと、このリポジトリの中身があなたのGitHubに複製され、そこからデプロイされます。
そのため、GitHubのアカウントが要ります。
すでにアカウントがあれば、ログインして手順3に進みます。

1. [GitHub](https://github.com/)を開き、右上の**Sign up**を押します。
2. メールアドレス、パスワード、ユーザー名、住んでいる国を入れ、画面の案内に従って進めます。
3. 人間かどうかを確かめるパズルが出たら、案内に従って答えます。広告を止める拡張機能を入れていると、パズルが出ないことがあります。そのときは、拡張機能を一時的に止めます。
4. メールに届いた確認のコード（8けたの数字）を入れると、アカウントができます。

ユーザー名は、複製したリポジトリのURL（`https://github.com/<ユーザー名>/...`）に出ます。

## 3. Vercelのアカウントを作る

すでにVercelのアカウントがあれば、ログインして手順4に進みます。

1. [Vercelの登録ページ](https://vercel.com/signup)を開きます。
2. **Continue with GitHub**を押します。GoogleやメールアドレスでもVercelのアカウントは作れますが、GitHubで作ると、あとでGitHubとつなぐ手間が省けます。
3. GitHubのログインの画面が出たら、ログインします。
4. VercelにGitHubのアカウントを使わせてよいかを尋ねる画面が出たら、許可するボタンを押します。
5. プランを尋ねられたら、個人で使う無料のプラン（**Hobby**）を選び、名前を入れて進みます。

Vercelのダッシュボードが開けば、アカウントができています。
これで、VercelとGitHubがつながります。
次からは、同じGitHubのアカウントでVercelにログインします。

::: warning 無料のプラン（Hobby）は個人の非商用だけ
Hobbyは、個人が自分のために使うためのプランです。
広告を載せる、お金を受け取って運営するなど、誰かの収入につながる使いかたはできません。
団体での運用や商用のときは、[Vercelのプランの説明](https://vercel.com/docs/plans/hobby)を確かめてください。
:::

## 4. Discordのアプリを作る

部屋に入るときのログインに、Discordを使います。
そのために、Discordのアプリを1つ作ります。
アプリといっても、プログラムを書くわけではありません。
Discordに「このサーバーからログインを頼む」と登録し、ログインに使う**Client ID**と**Client Secret**を受け取るだけです。
ボット（Bot）は作りません。

### アプリを作る

1. [Discord Developer Portal](https://discord.com/developers/applications)を開き、Discordのアカウントでログインします。
2. 右上の**New Application**を押します。
3. 「Create a new app」の画面で、**Name**に名前を入れます。この名前は、ログインのときにDiscordが出す確認の画面で、ログインする人に見えます。卓や配信の名前にすると分かりやすくなります（例：`Udonarium Axe`）。
4. **Team**の欄は、Discordのチームに入っている人にだけ出ます。出たときは、**Personal**のままにします。
5. 「By clicking Create, you agree to the Discord Developer Terms of Service and Developer Policy.」のチェックを入れます。開発者向けの規約に同意するという意味です。
6. 名前とチェックがそろうと、**Create**が押せるようになります。押します。
7. 人間かどうかを確かめる画面が出たら、案内に従って答えます。

アプリの画面（**General Information**）が開きます。
アイコンや説明は、入れなくても動きます。

### Client IDとClient Secretを控える

1. 左のメニューの**OAuth2**を開きます。
2. **Client information**の欄の、**Client ID**の下の**Copy**を押し、メモに貼り付けて控えます。
3. **Client Secret**は、「Hidden for security」と伏せてあります。その下の**Reset Secret**を押します。
4. 「Regenerate Secret Key?」と、本当に作り直すかを尋ねられます。作ったばかりのアプリなので、作り直しても困ることはありません。**Yes, do it!** を押します。2段階認証を設定しているアカウントでは、6けたの確認のコードを求められることがあります。
5. 「A new token was generated! Be sure to copy it as it will not be shown to you again.」と出て、新しいClient Secretが見えるようになります。**Copy**を押して控えます。

::: warning Client Secretは一度しか出ません
画面を離れると、Client Secretはもう見られません。
控え忘れたときは、もう一度**Reset Secret**を押して作り直します。
作り直すと前のものは使えなくなるので、サーバーに入れた値も入れ替えます。
:::

Discordのアプリに登録する戻り先のURL（Redirects）は、サーバーのURLが決まってから足します（手順12）。
ここでは、Client IDとClient Secretを控えるところまで進めます。
**Bot**の画面や、**OAuth2**の画面の**OAuth2 URL Generator**は使いません。
**OAuth2**の画面の**Public Client**は、オフのままにします。

## 5. `SESSION_SECRET`を作る

ログインのトークンに署名するための乱数を作ります。
自分で考えた文字列ではなく、パソコンに作らせてください。

### Windows

1. スタートボタンを押し、`PowerShell`と打って、出てきた**Windows PowerShell**を開きます。
2. 次の1行を貼り付けて、Enterキーを押します。

   ```powershell
   $b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
   ```

3. 64文字の英数字と記号（`+`、`/`）が1行出ます。それを選んでコピーし、メモに控えます。

### Mac

1. Spotlight（`command`＋スペース）で`ターミナル`と打ち、**ターミナル**を開きます。
2. 次の1行を貼り付けて、returnキーを押します。

   ```sh
   openssl rand -base64 48
   ```

3. 64文字の英数字と記号が1行出ます。それを選んでコピーし、メモに控えます。

出てきた文字列は、毎回違います。
デプロイするサーバーごとに、新しく作ってください。

## 6. Deployボタンを押す

下のボタンを押します。
トークン発行のボタンとは、入れる環境変数が違います。

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FXelltis%2Fudonarium_axe_backend%2Ftree%2Fmain%2Fapps%2Fvercel&env=ACCESS_CONTROL_ALLOW_ORIGIN,DISCORD_CLIENT_ID,DISCORD_CLIENT_SECRET,SESSION_SECRET&envDescription=%E3%81%9D%E3%82%8C%E3%81%9E%E3%82%8C%E3%81%AE%E6%AC%84%E3%81%AB%E5%85%A5%E3%82%8C%E3%82%8B%E5%80%A4%E3%81%AF%E3%80%81Learn%20More%E3%81%8B%E3%82%89%E9%96%8B%E3%81%8F%E6%89%8B%E9%A0%86%E3%81%AE%E3%83%9A%E3%83%BC%E3%82%B8%E3%81%AB%E3%81%82%E3%82%8A%E3%81%BE%E3%81%99%E3%80%82&envLink=https%3A%2F%2Fxelltis.github.io%2Fudonarium_axe_backend%2Fserver%2Fvercel%23_7-%E7%92%B0%E5%A2%83%E5%A4%89%E6%95%B0%E3%82%92%E5%85%A5%E3%82%8C%E3%82%8B&project-name=my-udonarium-rooms-vercel&repository-name=my-udonarium-rooms-vercel)

<DeployMap kind="vercel-rooms" />

Vercelの新しいプロジェクトを作る画面（**New Project**）が開きます。
ログインしていないときは「Sign in to clone and deploy.」と出るので、**Continue with GitHub**を押してログインします。

このボタンは、このリポジトリの`apps/vercel`だけを、あなたのGitHubに新しいリポジトリとして複製し、そこからVercelにデプロイします。
このリポジトリそのものは変わりません。

**New Project**の画面の、リポジトリを作るカードで、複製先を決めます。
カードには「Create a Git repository to easily update your project after deploying it.」と書いてあります。

1. **Git Providers**の中から、**GitHub**を押します。
2. **Git Scope**で、自分の個人のアカウントを選びます。無料のプランでは、GitHubの組織（Organization）の非公開リポジトリからはデプロイできません。
3. 自分のアカウントが出てこないときは、**Git Scope**の中の**Add GitHub Scope**を選びます。GitHubの画面が開くので、Vercelを入れる先に自分のアカウントを選び、**Install**を押します。
4. **Private Repository Name**の欄には、`my-udonarium-rooms-vercel`が入っています。そのままで構いません。身内用と公開用など、2つ以上置くときは、名前を変えます。
5. 名前の欄の中のスイッチで、非公開（private）にするか公開にするかを選べます。最初は非公開になっています。どちらでも動くので、そのままにします。
6. **Create**を押します。

## 7. 環境変数を入れる

**Add Environment Variables**のカードに、環境変数を入れる欄が4つ出ます。
左の**Name**には名前が入っているので、右の**Value**に値を入れます。

| 名前                          | 入れる値                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| `ACCESS_CONTROL_ALLOW_ORIGIN` | 手順1のOrigin（例：`https://axe.example.com`）。2つ以上あるときはカンマで区切る。`*`は使えない |
| `DISCORD_CLIENT_ID`           | 手順4で控えたClient ID                                                                         |
| `DISCORD_CLIENT_SECRET`       | 手順4で控えたClient Secret                                                                     |
| `SESSION_SECRET`              | 手順5で作った乱数                                                                              |

`ACCESS_CONTROL_ALLOW_ORIGIN`に`*`と書くと、Discordから戻る先として認めないので、だれもログインできません。
AxeのOriginを、名前で書いてください。

値は、コピーして貼り付けます。前後に空白や改行が入らないように気をつけてください。

## 8. デプロイする

**Deploy**を押し、ビルドが終わるのを待ちます（1〜2分ほど）。
「Deployment completed.」と出て、デプロイできたことを知らせる画面に変わったら、ダッシュボードへ進むボタンを押して、プロジェクトの画面に進みます。

この時点では、まだRedisとBlobのストアがつながっていません。
そのため、部屋のサーバーは`config-invalid`を返します。
次の手順でつなげば直ります。

## 9. Redisをつなぐ

Redisは、部屋の状態、部屋の一覧、ログインした人のアカウントを置くデータベースです。
VercelのMarketplaceから、Upstashの無料のRedis（**Upstash for Redis**）を作ってつなぎます。

1. プロジェクトの画面で、左のサイドバーの**Storage**を開きます。
2. データベースを作るボタン（**Create Database**か**Create Storage**）を押し、Marketplaceのデータベースの一覧を出します。
3. 一覧から、**Upstash for Redis**（Upstashの行）を選びます。名前が**Redis**だけの行は、Redis Cloudという別のサービスなので選びません。
4. **Install**を押します。初めてUpstashを使うときは「Install Upstash」の画面が出るので、**Create New Upstash Account**を選んで**Continue**を押します。
5. **Primary Region**（置く場所）で、東京（**Tokyo**、`hnd1`）を選びます。部屋のサーバーも東京で動くので、近くに置くと速くなります。あとから変えられません。
6. **Read Regions**は空のまま、**Eviction**はオフのままにします。**Eviction**をオンにすると、データベースがいっぱいになったときに、部屋のデータが消されることがあります。
7. プラン（料金の種類）は、無料の**Free**を選び、**Continue**を押します。**Prod Pack**と**Auto Upgrade**は有料のものなので、選びません。
8. **Database Name**に名前（例：`udonarium-rooms`）を入れ、**Create**を押します。
9. できたデータベースの画面で、**Connect Project**を押します。
10. 「Connect Project」の画面で、このプロジェクトを選びます。**Environments**は、Development、Preview、Productionのすべてにチェックが入ったままにします。**Custom Prefix**の欄は空のままにします。
11. **Connect**を押します。

Freeのプランで作れるデータベースは、1つのUpstashのアカウントに1つまでです。
1か月に使えるコマンドの数などにも上限があります。部屋に人がつながっているだけでも1時間に1,900回ほど使い、同じ部屋の人が別々のインスタンスにつながると、やりとりもRedisを通るので、卓1つで使い切ることもあります（→ [費用と上限](/operate/costs#vercel版)）。

つないだら、変数が入ったかを確かめます。

1. 左のサイドバーの**Environment Variables**を開きます。
2. 一覧に、`REDIS_URL`か`KV_URL`があるかを見ます。ほかに`KV_REST_API_URL`などの変数も入りますが、部屋のサーバーは使いません。

どちらかがあれば、次に進みます。
どちらも無いときは、`REDIS_URL`を手で足します。
Upstashのデータベースの画面に出ている、`rediss://`で始まる接続先の文字列をコピーし、**Name**を`REDIS_URL`、**Value**をその文字列にして**Save**を押します。
`https://`で始まるもの（REST APIのURL）は使えません。

## 10. Blobのストアをつなぐ

Vercel Blobは、部屋に置いた画像と音声の置き場です。

1. 左のサイドバーの**Storage**を開き、**Create Storage**を押します。
2. **Blob**を選び、**Continue**を押します。
3. アクセスの種類を**Private**にします。**Public**にすると、URLを知っている人ならだれでも画像と音声を読めてしまいます。あとから変えられないので、間違えたときは作り直します。
4. 置く場所（リージョン）を選ぶ欄で、東京（**Tokyo**、`hnd1`）を選びます。これも、あとから変えられません。
5. 名前（例：`udonarium-rooms-assets`）を入れて、**Create a new Blob store**を押します。
6. つなぐ環境を尋ねられます。最初はProductionとPreviewにチェックが入っているので、そのままにします。

つなぐと、`BLOB_STORE_ID`と`BLOB_READ_WRITE_TOKEN`などの変数がプロジェクトに入ります。
**Environment Variables**の一覧で、`BLOB_STORE_ID`があるかを確かめます。
Vercelの上では、これで読み書きできます。

## 11. デプロイし直す

RedisとBlobの変数は、いま動いているデプロイには入っていません。
デプロイし直して、読み込ませます。

1. 左のサイドバーの**Deployments**を開きます。
2. いちばん上（最新）のデプロイの右の **…** から、**Redeploy**を選びます。古いデプロイからはやり直せないので、いちばん上のものを選びます。
3. 「Redeploy」の画面が出ます。**Choose Environment**は**Production**のままにし、**Use existing Build Cache.** のチェックは外したままにします。
4. **Redeploy**を押します。1〜2分で、新しいデプロイに替わります。

## 12. URLを控えて、Discordに戻り先を登録する

プロジェクトの画面の最初のページ（Overview）に、本番のドメインが出ています。
`my-udonarium-rooms-vercel.vercel.app`のような名前です。
この前に`https://`を付けたものが、**部屋のサーバーのURL**です。
このあとの手順では、`https://my-udonarium-rooms-vercel.vercel.app`として書きます。

Discordでログインしたあと、Discordは決められたURLにだけ戻ります。

<LoginFlow />

その戻り先として、部屋のサーバーのURLの後ろに`/v1/login/discord/callback`を付けたものを登録します。

```text
https://my-udonarium-rooms-vercel.vercel.app/v1/login/discord/callback
```

1. [Discord Developer Portal](https://discord.com/developers/applications)で、手順4で作ったアプリを開き、左のメニューの**OAuth2**を開きます。
2. **Redirects**の欄の**Add Redirect**を押します。すでに1つ登録してあるときは、ボタンの名前が**Add Another**になっています。
3. 出てきた欄に、上の形のURLを入れます。`my-udonarium-rooms-vercel.vercel.app`のところは、上で控えた自分のドメインにします。
4. 画面の下に「Careful — you have unsaved changes!」という帯が出るので、**Save Changes**を押します。押さないと、登録されません。
5. 帯が消えれば、登録できています。「You provided an invalid redirect URI.」と出たときは、URLの形が違います。`https://`から始まっているか、前後に空白が入っていないかを確かめます。

URLは上の形のとおりに書き、末尾に`/`を付けません。
1文字でも違うと、ログインのときにDiscordが`Invalid OAuth2 redirect_uri`を出します。
戻り先は、1つのアプリに複数登録できます。
あとで独自ドメインで公開するときは、そのドメインのURLも足します（→ [独自ドメインで公開する](/server/configuration#独自ドメインで公開する)）。
運営する人の管理画面を使うときは、同じドメインで末尾を`/admin/login/callback`にしたURLも足します（→ [管理画面とBAN](/operate/admin#使えるようにする)）。

`*-git-*.vercel.app`のような、プレビューのデプロイのURLは使えません。
プレビューのURLはデプロイのたびに替わるので、そこからはログインできません。

## 13. 動いているか確かめる

ブラウザで、部屋のサーバーのURLを開きます。

```text
https://my-udonarium-rooms-vercel.vercel.app/
```

`{"message":"Hello udonarium-backend-vercel!"}`と出れば、サーバーは動いています。

続いて、設定が読めているかを確かめます。
次のURLを開きます。

```text
https://my-udonarium-rooms-vercel.vercel.app/v1/login/discord
```

| 出たもの                        | 意味                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `{"error":"invalid-request"}`   | 正しく動いています。ログインに要る情報をブラウザから付けていないので断っています。Axeから開くときは、Axeが付けます |
| `{"error":"login-unavailable"}` | ログインの3つ（`DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET`、`SESSION_SECRET`）が入っていません                    |
| `{"error":"config-invalid"}`    | 設定が足りないか、形が違います。下のログを見てください                                                             |

`config-invalid`のときは、左のサイドバーの**Logs**を開きます。
足りない設定の名前が、ログに出ています。
環境変数の直しかたは、[設定項目](/server/configuration#値を変える)にあります。
無料のプランでは、ログは1時間しか残らないので、URLを開いた直後に見てください。
直したら、手順11のとおりデプロイし直します。

## 14. Axeにつなぐ

最後に、Axeの設定のファイルを書き換えて、Axeと部屋のサーバーをつなぎます。
書き換えるのは、Axeを配信している場所（`index.html`のあるフォルダ）の中の、`assets/config.json`です。

```text
（Axeの配信先）
 ├─ index.html
 └─ assets/
     └─ config.json   ← これ
```

このファイルを開き、`transport`を`"server"`にして、`backend.url`に部屋のサーバーのURLを書きます。

```json
{
  "transport": "server",
  "backend": {
    "url": "https://my-udonarium-rooms-vercel.vercel.app"
  }
}
```

`config.json`はテキストエディターで書きます。
WordやGoogleドキュメントのような文書の作成ソフトは、見えない書式を混ぜるので使えません。
[Visual Studio Code](https://code.visualstudio.com/)のようなプログラム向けのエディターがあれば、それがいちばん確実です。
パソコンに最初から入っているものでも、次のようにすれば書けます。

- Windowsでは、ファイルを右クリックして**プログラムから開く**→**メモ帳**を選びます。
- Macでは、**テキストエディット**で開きます。先にメニューの**編集**→**自動置換**で、**スマート引用符**のチェックを外します。入れたままだと、打った`"`が`“`や`”`に置き換わり、Axeが設定を読めなくなります。

書き換えた`config.json`を配信先に置き直して、Axeを開きます。

1. ロビーの上に「Discordでログイン」が出ていれば、Axeが部屋のサーバーにつながっています。
2. 「Discordでログイン」を押し、Discordの画面で許可します。Axeに戻り、ログインした名前が出れば、ログインは成功です。
3. 部屋を作ります。作った人がGMになります。
4. ほかのブラウザ（または別の人）から同じ部屋に入れれば、完成です。ログインしていない人は、見学として入ります。

Axe側の設定の詳しい意味は、[Axeの設定](/guide/client-config#サーバー版のとき)にあります。
つながらないときは、[サーバー版で困ったとき](/server/troubleshooting)を見てください。

## 15. 更新のワークフローを入れる

新しい版が出たときに、GitHubの画面でボタンを押すだけで上げられるようにしておきます。
Deployボタンが作ったリポジトリは、このリポジトリとは別のものです。
このリポジトリが新しくなっても、あなたのサーバーは自動では変わりません。
新しい版を取り込むしくみ（GitHub Actionsのワークフロー）を、自分のリポジトリに入れます。

1. [GitHub](https://github.com/)で、手順6で複製した自分のリポジトリを開きます。
2. ファイルの一覧の上の**Add file**から、**Create new file**を選びます。
3. ファイルの名前の欄に、`.github/workflows/update.yml`と入れます。`/`を打つたびに、フォルダとして区切られます。
4. 下の中身を、右上のコピーのボタンですべてコピーし、大きな入力欄に貼り付けます。
5. 右上の**Commit changes...** を押し、出てきた画面でもう一度**Commit changes**を押します。

<<< @/../scripts/update/workflow.yml

ファイルを足すと、Vercelがデプロイし直しますが、サーバーの中身は変わりません。
これで、置く作業は終わりです。
新しい版が出たときの上げかたは、[新しい版にする](/operate/update#_2-新しい版にする)にあります。

## 置いたあと

- 新しい版が出たら：[新しい版にする](/operate/update)
- 設定を変えたい：[設定項目](/server/configuration)
- うまくいかない：[困ったとき](/server/troubleshooting)
- 身内の外にも開く：[運営する](/operate/)
