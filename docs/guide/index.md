# はじめに

このドキュメントは、Udonarium Axe（以下Axe）を配信する人が、Axeにつなぐサーバーを自分で置くためのものです。
サーバーを置くのが初めてでも進められるように書いています。

Axeは、HTMLとJavaScriptのファイルだけでできています。
ファイルを置けばブラウザで開けますが、参加者どうしをつなぐには、Axeの外にサーバーが要ります。
そのサーバーを置くのが、このドキュメントの目的です。
Axe本体の置きかたは、[Axeの利用ガイド](https://xelltis.github.io/udonarium_axe/)にあります。

## 置くまでの流れ

<StepFlow numbered :steps="[
  { title: 'どれを置くか決める', text: '長所と短所を見比べる', link: '/guide/choose' },
  { title: '手順のページを上から進める', text: '要ることは、すべてそのページにある' },
]" />

1. [どれを置くか](/guide/choose)で長所と短所を見比べて、置くものを1つ決めます。
2. 決めたものの手順のページを開き、上から順に進めます。アカウント作りから、Axeにつなぎ、新しい版に上げるしくみを入れるところまで、要ることはすべてそのページに書いてあります。

   | 置くもの                               | 手順のページ                                         |
   | -------------------------------------- | ---------------------------------------------------- |
   | PHP版（SkyWay版）                      | [レンタルサーバーに置く（PHP版）](/skyway/php)       |
   | Vercel版のトークン発行（SkyWay版）     | [Vercelに置く（SkyWay版）](/skyway/vercel)           |
   | Cloudflare版のトークン発行（SkyWay版） | [Cloudflareに置く（SkyWay版）](/skyway/cloudflare)   |
   | Cloudflare版（サーバー版）             | [Cloudflareに置く（サーバー版）](/server/cloudflare) |
   | Vercel版の部屋のサーバー（サーバー版） | [Vercelに置く（サーバー版）](/server/vercel)         |

置いたあとに読むページは、次のとおりです。

- 新しい版が出たら：[新しい版にする](/operate/update)
- うまくいかないとき：[SkyWay版で困ったとき](/skyway/troubleshooting)、[サーバー版で困ったとき](/server/troubleshooting)
- 身内の外にも開くなら：[運営する](/operate/)

## 用語

| 用語                 | 意味                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| トークン発行サーバー | SkyWay版で、AxeにSkyWayの認証トークン（使うための許可証）を作って渡すサーバー。PHP版・Vercel版・Cloudflare版           |
| 部屋のサーバー       | サーバー版で、参加者がつながる先。部屋ごとに卓の状態を持つ。Cloudflare版かVercel版                       |
| 部屋のアセット       | サーバー版で、部屋のサーバーが部屋ごとに預かる画像と音声                                                 |
| 席                   | 部屋に入っている1人ぶんの場所。役割（GM・PL・見学）を持つ                                                |
| Origin（オリジン）   | Webページの出どころ。`https://axe.example.com`のように、スキーム・ホスト名・ポートの組で、パスは含まない |
| CORS                 | ほかのOriginのページからのリクエストを受けるかどうかを、サーバーがブラウザに伝えるしくみ                 |
| JWT                  | 署名付きの小さなデータ。SkyWayのトークンや、ログインのトークンはJWTの形をしている                        |
| Worker               | Cloudflareの上で動く小さなプログラム。Cloudflare版はWorker                                               |
| R2                   | Cloudflareのファイル置き場。取り出すときの転送料がかからない                                             |
| Durable Objects      | Cloudflareの、状態を持てるWorker。Cloudflare版では部屋ごとに1つ置く                                      |
