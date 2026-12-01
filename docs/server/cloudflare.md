# Cloudflareに置く（サーバー版）

サーバー版のAxeで遊ぶための部屋のサーバーを、自分のCloudflareのアカウントに置く手順です。
Deploy to Cloudflareのボタンを使うので、ブラウザの操作だけで進められます。
かかる時間は、アカウント作りを含めて1時間ほどです。

準備からAxeにつなぐところまでを、このページに順に書いています。
ほかのページを先に読まなくても、上から進めれば置き終わります。

::: info 画面の言葉
Cloudflareの画面は、日本語でも表示できます（右上のプロフィールから**Settings**の**Language**で選びます）。
このページでは、ボタンやメニューの名前を英語の表示で書きます。
日本語の表示にしているときは、対応する日本語の名前（**Settings**なら「設定」）を探してください。
GitHubとDiscordのアプリを作る画面（Discord Developer Portal）は、英語で表示されます。
:::

## 0. 用意するもの

- 配信しているAxe（開いたときのURLが分かれば足ります）
- メールアドレス（GitHubとCloudflareのアカウントを作るため）
- Discordのアカウント（ログインに使うアプリを作るため。ふだん使っているもので構いません）
- クレジットカードかPayPal（R2を使い始めるときに登録が要ります。無料枠の中なら請求はありません）

Axeをまだ置いていないときは、先に[Axeの利用ガイド](https://xelltis.github.io/udonarium_axe/guide/quickstart)で置き場所を決めてください。

途中で、次の値を入れたり控えたりします。
パソコンの中にメモのファイルを1つ作り、そこに貼り付けながら進めると迷いません。

| 値                     | 手に入れるところ | 使う手順       |
| ---------------------- | ---------------- | -------------- |
| AxeのOrigin            | 手順1            | 手順8、10      |
| DiscordのClient ID     | 手順5            | 手順8          |
| DiscordのClient Secret | 手順5            | 手順8          |
| `SESSION_SECRET`       | 手順6            | 手順8          |
| 部屋のサーバーのURL    | 手順9            | 手順11、12、13 |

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

## 3. Cloudflareのアカウントを作る

すでにCloudflareのアカウントがあれば、ログインして手順4に進みます。

1. [Cloudflareの登録ページ](https://dash.cloudflare.com/sign-up)を開きます。
2. メールアドレスとパスワードを入れて登録します。GitHubやGoogleのアカウントで登録することもできます。
3. 届いた確認のメールを開き、中のリンクを押します。

無料のプラン（Free）のままで動きます。
部屋のサーバーが使うDurable Objectsも、無料のプランで使えます。

## 4. R2とAnalytics Engineを使い始める（アカウントに一度だけ）

### R2

R2は、部屋に置いた画像と音声の置き場です。
使い始めるには、アカウントで申し込みが要ります。
無料枠（1か月に10GBの保存と、決まった回数の読み書き）の範囲なら、料金はかかりません。
ただし、申し込みには支払い方法の登録が要ります。

1. [Cloudflareのダッシュボード](https://dash.cloudflare.com/)で、左のメニューの**Storage & databases**から**R2 object storage**（または**R2**）を開き、**Overview**を開きます。
2. R2をまだ使っていないアカウントでは、R2を使い始めるための案内と、申し込みのボタン（**Add R2 subscription to my account**など）が出ます。ボタンを押します。
3. 画面に従って、支払い方法（クレジットカードかPayPal）を登録し、申し込みを済ませます。料金は、無料枠を超えて使った分だけです。
4. R2の画面に戻り、バケットの一覧（まだ空です）が出ていれば、使い始められています。

バケット（R2の中の入れ物）は、このあとのデプロイで自動で作られます。
ここでは作りません。

::: warning 申し込みを忘れるとデプロイが失敗します
R2を使い始めていないアカウントでは、バケットを作れずにデプロイが止まります。
エラーに「Please enable R2 through the Cloudflare Dashboard」と出たら、この手順を済ませてからやり直してください。
:::

### Analytics Engine

Analytics Engineは、部屋で起きたこと（入った・出た・削除したなど）の記録の置き場です（→ [部屋の記録](/operate/#部屋の記録)）。
使い始めていないアカウントでは、Workerをデプロイできません。

1. ダッシュボードで、`https://dash.cloudflare.com/<アカウントID>/workers/analytics-engine`を開きます。アカウントIDは、ダッシュボードのURLの`dash.cloudflare.com/`のすぐあとにある英数字です。
2. 空のデータセットを作る画面が出たら、**Dataset Name**に`udonarium_axe_rooms`、**Dataset Binding**に`METRICS`を入れて作ります。部屋のサーバーが書くデータセットと同じ名前です。

::: warning 使い始めていないとデプロイが失敗します
エラーに「You need to enable Analytics Engine」（`code: 10089`）と出たら、この手順を済ませてからやり直してください。
初めてのデプロイがここで止まったときは、その前にR2のバケット（手順8で名前を付けたもの）だけが作られています。
Workerがまだ無いので、やり直すと同じ名前のバケットを作ろうとして止まります。
中身が空なのを確かめて、そのバケットを消してからやり直してください。
:::

## 5. Discordのアプリを作る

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

Discordのアプリに登録する戻り先のURL（Redirects）は、WorkerのURLが決まってから足します（手順11）。
ここでは、Client IDとClient Secretを控えるところまで進めます。
**Bot**の画面や、**OAuth2**の画面の**OAuth2 URL Generator**は使いません。
**OAuth2**の画面の**Public Client**は、オフのままにします。

## 6. `SESSION_SECRET`を作る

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

## 7. Deployボタンを押す

下のボタンを押します。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Xelltis/udonarium_axe_backend/tree/main/apps/cloudflare)

Cloudflareにログインしていないときは、先にログインの画面が出ます。
ログインすると、Cloudflareのデプロイの画面（「Set up your application」）が開きます。

<DeployMap kind="cloudflare" />

このボタンは、このリポジトリの`apps/cloudflare`だけを、あなたのGitHubに新しいリポジトリとして複製し、そこからCloudflareにデプロイします。
このリポジトリそのものは変わりません。

初めてのときは、CloudflareとGitHubをつなぎます。

1. **Configure repository**の欄の**Git account**を開き、**Connect GitHub**を選びます。
2. GitHubの画面で、**Cloudflare Workers and Pages**というGitHubのアプリを入れるよう求められます。入れる先には、自分の個人のアカウントを選びます。
3. 使わせるリポジトリを尋ねられたら、**All repositories**を選び、**Install & Authorize**（または**Install**）を押します。ボタンが新しいリポジトリを作るので、まだ無いリポジトリは**Only select repositories**では選べません。置いたあとで、GitHubの**Settings**の**Applications**から、作られたリポジトリだけに絞れます。
4. Cloudflareのデプロイの画面に戻り、**Git account**（Git アカウント）に自分のGitHubのアカウントが出ていれば、つながっています。

GitHubから戻ったときに、すでにあるリポジトリを選ぶ画面（「Select a repository」）が出ることがあります。
それはDeployボタンの画面ではないので、進めずに、このページのDeployボタンをもう一度押します。
正しい画面には、新しく作るプロジェクトの名前の欄と、`ACCESS_CONTROL_ALLOW_ORIGIN`などを入れる欄があります。

## 8. 設定を入れて、デプロイする

デプロイの画面（日本語の表示では「アプリケーションをセットアップする」）で、上から順に次のものを決めます。
欄の名前は、日本語の表示のものを先に、英語の表示のものを括弧の中に書きます。
欄によっては、その下に、このリポジトリが付けた日本語の説明が出ます。

| 項目                                                                       | 入れるもの                                                                                                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Git アカウント**（Git account）                                          | 自分のGitHubのアカウント                                                                                                                                  |
| **プライベート Git リポジトリを作成する**（Create private Git repository） | 複製先を非公開にするかのチェック。どちらでも動く。迷ったらチェックを入れたままにする                                                                      |
| **プロジェクト名**（Worker name）                                          | 例：`udonarium-axe-backend`。Workerの名前になり、WorkerのURLに入る。複製先のリポジトリも、この名前で作られる                                              |
| **Select R2 バケット**                                                     | **+ 新規作成**のままにし、その下のバケットの名前の欄を`<プロジェクト名>-assets`に書き換える（例：`udonarium-axe-backend-assets`）                         |
| `ACCESS_CONTROL_ALLOW_ORIGIN`                                              | 最初から入っている`http://localhost:4200`を消して、手順1のOriginを入れる（例：`https://axe.example.com`）。2つ以上あるときはカンマで区切る。`*`は使えない |
| `ROOM_RETENTION_HOURS`                                                     | 最後の1人が抜けてから部屋を消すまでの時間。`24`のままで構わない                                                                                           |
| `DISCORD_CLIENT_ID`                                                        | 手順5で控えたClient ID                                                                                                                                    |
| `DISCORD_CLIENT_SECRET`                                                    | 手順5で控えたClient Secret                                                                                                                                |
| `SESSION_SECRET`                                                           | 手順6で作った乱数                                                                                                                                         |

- プロジェクト名には、英小文字、数字、`-`だけを使います。同じ名前のリポジトリやWorkerがすでにあると作れません。
- R2のバケットの欄に、すでにあるバケットが並んでいても、選びません。ほかのサーバーのバケットを選ぶと、そのサーバーの画像と音声と混ざります。
- バケットの名前の欄には、プロジェクト名を変えても、最初の名前（`udonarium-axe-backend`）が入ったままです。2つ目を置くときに名前がぶつからないように、プロジェクト名に`-assets`を付けた名前にします。
- 値は、コピーして貼り付けます。前後に空白や改行が入らないように気をつけてください。
- ログインの3つ（`DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET`、`SESSION_SECRET`）は、入れないと先に進めない欄です。
- ビルドとデプロイのコマンドの欄は、最初から入っているままにします。
- **プレビュービルドを有効化**は、最初のままにします。**Cloudflare Accessで保護**には、チェックを入れません。入れると、Workerの前にCloudflareのログインが挟まり、Axeからつながらなくなります。

すべて入れたら、画面のいちばん下の**デプロイ**（Create and deploy）を押します。
リポジトリの複製、R2のバケットの作成、部屋のサーバー（Durable Objects）の作成、Workerのデプロイが、まとめて行われます。

画面は、ビルドの様子（**Build details**と**Build log**）に変わります。
数分かかるので、終わるまで待ちます。
うまくいくと、**Build log**の最後に、`https://<Workerの名前>.<アカウントのサブドメイン>.workers.dev`の形のURLが出ます。

## 9. WorkerのURLを確かめる

1. [Cloudflareのダッシュボード](https://dash.cloudflare.com/)で、左のメニューの**Workers & Pages**を開きます。メニューがまとめて畳まれているときは、**Compute**の中にあります。
2. 一覧から、手順8で付けた名前のWorkerを開きます。
3. Workerの画面の**Domains**のタブに、`https://<Workerの名前>.<アカウントのサブドメイン>.workers.dev`の形のURLが出ています。画面の右上の**Visit**を押しても、そのURLが開きます。

このURLが、**部屋のサーバーのURL**です。
このあとの手順では、`https://udonarium-axe-backend.yourname.workers.dev`として書きます。

デプロイが失敗していたときは、Workerの画面の**Deployments**のタブを開き、いちばん下の**View build history**を押して、失敗したビルドのログを見ます。
原因を直したら、そのビルドの **…** から**Retry build**を選ぶと、やり直せます。
困ったときの見かたは、[サーバー版で困ったとき](/server/troubleshooting#デプロイでつまずく)にあります。

## 10. Originの設定を確かめる

`ACCESS_CONTROL_ALLOW_ORIGIN`と`ROOM_RETENTION_HOURS`は、複製したリポジトリの`wrangler.jsonc`というファイルからも読まれます。
複製したリポジトリに変更が入るたびに、Cloudflareは自動でデプロイし直し、そのとき`wrangler.jsonc`の値で設定を上書きします。
`wrangler.jsonc`の中が手元で試すための値（`http://localhost:4200`）のままだと、次のデプロイでAxeからつながらなくなります。
最初のうちに、ファイルの値を確かめておきます。

1. GitHubで、手順8で複製したリポジトリを開きます。
2. `wrangler.jsonc`を開き、`"ACCESS_CONTROL_ALLOW_ORIGIN"`の行を探します。
3. 値がAxeのOriginになっていれば、手順11に進みます。
4. `"http://localhost:4200"`のままなら、ファイルの右上の鉛筆の形のボタン（**Edit this file**）を押し、`"http://localhost:4200"`を`"https://axe.example.com"`のように、AxeのOriginに書き換えます。前後の`"`は消さないでください。
5. 右上の**Commit changes...** を押し、出てきた画面でもう一度**Commit changes**を押します。

書き換えると、Cloudflareが自動でデプロイし直します。
1〜2分待ってから、次に進みます。

`DISCORD_CLIENT_ID`など、ログインの3つはシークレットとしてWorkerに置かれているので、`wrangler.jsonc`には書きません。
デプロイし直しても消えません。

## 11. Discordに戻り先を登録する

Discordでログインしたあと、Discordは決められたURLにだけ戻ります。

<LoginFlow />

その戻り先として、部屋のサーバーのURLの後ろに`/v1/login/discord/callback`を付けたものを登録します。

```text
https://udonarium-axe-backend.yourname.workers.dev/v1/login/discord/callback
```

1. [Discord Developer Portal](https://discord.com/developers/applications)で、手順5で作ったアプリを開き、左のメニューの**OAuth2**を開きます。
2. **Redirects**の欄の**Add Redirect**を押します。すでに1つ登録してあるときは、ボタンの名前が**Add Another**になっています。
3. 出てきた欄に、上の形のURLを入れます。`udonarium-axe-backend.yourname.workers.dev`のところは、手順9で確かめた自分のURLにします。
4. 画面の下に「Careful — you have unsaved changes!」という帯が出るので、**Save Changes**を押します。押さないと、登録されません。
5. 帯が消えれば、登録できています。「You provided an invalid redirect URI.」と出たときは、URLの形が違います。`https://`から始まっているか、前後に空白が入っていないかを確かめます。

URLは上の形のとおりに書き、末尾に`/`を付けません。
1文字でも違うと、ログインのときにDiscordが`Invalid OAuth2 redirect_uri`を出します。
戻り先は、1つのアプリに複数登録できます。
あとでカスタムドメインを付けたときは、そのドメインのURLも足します（手順14）。
運営する人の管理画面を使うときは、同じドメインで末尾を`/admin/login/callback`にしたURLも足します（→ [管理画面とBAN](/operate/admin#使えるようにする)）。

## 12. 動いているか確かめる

ブラウザで、部屋のサーバーのURLを開きます。

```text
https://udonarium-axe-backend.yourname.workers.dev/
```

`{"message":"Hello udonarium-axe-backend!"}`と出れば、Workerは動いています。
初めてデプロイした直後は、エラーの画面が出ることがあります。
1分ほど待ってから、開き直してください。

続いて、設定が読めているかを確かめます。
次のURLを開きます。

```text
https://udonarium-axe-backend.yourname.workers.dev/v1/login/discord
```

| 出たもの                        | 意味                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `{"error":"invalid-request"}`   | 正しく動いています。ログインに要る情報をブラウザから付けていないので断っています。Axeから開くときは、Axeが付けます |
| `{"error":"login-unavailable"}` | ログインの3つ（`DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET`、`SESSION_SECRET`）が入っていません                    |
| `{"error":"config-invalid"}`    | 設定が足りないか、形が違います。Workerのログを見てください                                                         |

`login-unavailable`や`config-invalid`のときは、[設定項目](/server/configuration#値の置き場所)を見て直します。
足りない設定の名前は、Workerの画面の**Logs**（または**Observability**）に出ています。

## 13. Axeにつなぐ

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
    "url": "https://udonarium-axe-backend.yourname.workers.dev"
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

## 14. カスタムドメインを付ける

`*.workers.dev`のURLのままでも遊べますが、**本番ではカスタムドメインを付けてください**。
画像と音声を近くのデータセンターに置いておくしくみ（Cache API）は、`*.workers.dev`では働きません。
そのままだと、毎回R2から読むことになり、遅くなり、読み出しの回数も増えます。

カスタムドメインを付けるには、自分のドメイン（例：`example.com`）を持っていて、そのDNSをCloudflareで管理している必要があります。

### ドメインをCloudflareに移す

まだCloudflareでドメインを管理していないときは、先にドメインを足します。

1. ダッシュボードで**Domains**を開き、**Onboard a domain**を押します。
2. ドメイン（`example.com`の形。`www.`などは付けない）を入れて進み、プランは**Free**を選びます。
3. Cloudflareが、2つのネームサーバーの名前を示します。
4. ドメインを買ったところ（お名前.comなど）の管理画面で、ネームサーバーを、示された2つに書き換えます。DNSSECを使っているときは、先に止めておきます。
5. Cloudflareで切り替わったことが確かめられると、ドメインが有効になります。数時間かかることもあります。

### Workerにドメインを付ける

1. **Workers & Pages**からWorkerを開き、**Domains**のタブを開きます。タブが無いときは、**Settings**の**Domains & Routes**を開きます。
2. ドメインを足すボタン（**Add Domain**、または**Add**から**Custom Domain**）を押します。
3. `backend.example.com`のように、管理しているドメインの下の名前を入れて、足します（**Add Custom Domain**）。
4. 一覧に、入れたドメインが出れば付いています。証明書ができるまで、数分かかることがあります。

DNSのレコードと証明書は、Cloudflareが作ります。

::: warning このWorkerのためだけのホスト名にする
Axeやほかのサービスとは別の、このWorkerのためだけのホスト名にしてください。
置かれたSVGが万一文書として開かれても、そのホスト名のcookieを読ませないためです。
詳しくは[安全のしくみ](/operate/security#svgはサンドボックスに入れて配る)にあります。
:::

ドメインを付けたら、次の3つを新しいドメインに変えます。

- Axeの`config.json`の`backend.url`（例：`https://backend.example.com`）
- Discordのアプリの戻り先（`https://backend.example.com/v1/login/discord/callback`を足す）
- 確かめるときに開くURL

Discordの戻り先は、Axeの`backend.url`と同じドメインで登録します。
`*.workers.dev`で登録したままカスタムドメインから使うと、Discordが`Invalid OAuth2 redirect_uri`を出して、ログインできません。

## 15. 更新のワークフローを入れる

新しい版が出たときに、GitHubの画面でボタンを押すだけで上げられるようにしておきます。
Deployボタンが作ったリポジトリは、このリポジトリとは別のものです。
このリポジトリが新しくなっても、あなたのサーバーは自動では変わりません。
新しい版を取り込むしくみ（GitHub Actionsのワークフロー）を、自分のリポジトリに入れます。

1. [GitHub](https://github.com/)で、手順8で複製した自分のリポジトリを開きます。
2. ファイルの一覧の上の**Add file**から、**Create new file**を選びます。
3. ファイルの名前の欄に、`.github/workflows/update.yml`と入れます。`/`を打つたびに、フォルダとして区切られます。
4. 下の中身を、右上のコピーのボタンですべてコピーし、大きな入力欄に貼り付けます。
5. 右上の**Commit changes...** を押し、出てきた画面でもう一度**Commit changes**を押します。

<<< @/../scripts/update/workflow.yml

ファイルを足すと、Cloudflareがデプロイし直しますが、サーバーの中身は変わりません。
これで、置く作業は終わりです。
新しい版が出たときの上げかたは、[新しい版にする](/operate/update#_2-新しい版にする)にあります。

## 置いたあと

- 新しい版が出たら：[新しい版にする](/operate/update)
- 設定を変えたい：[設定項目](/server/configuration)
- うまくいかない：[困ったとき](/server/troubleshooting)
- 身内の外にも開く：[運営する](/operate/)
