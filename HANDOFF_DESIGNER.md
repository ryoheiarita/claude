# BWITHU プロトサイトに Claude でプロトを上げる手順 (デザイナー向け)

Claude (Claude Code) に頼むと、作ったプロトタイプを BWITHU プロトサイトに載せられます。
サイト: https://ryoheiarita.github.io/claude/ (パスワードは有田さんから別途もらってください)

しくみ: GitHub のリポジトリ `ryoheiarita/claude` の `docs/` フォルダが、そのままサイトとして公開されています。
Claude がファイルを置き、トップ一覧にカードを足し、GitHub に送る (push) と 1〜2 分でサイトに出ます。

---

## A. 有田さん側の準備 (1 回だけ)

1. デザイナーの GitHub ユーザー名を聞く。
2. リポジトリに招待する: GitHub の `ryoheiarita/claude` → Settings → Collaborators → Add people → ユーザー名。
   (ターミナルなら `gh api -X PUT repos/ryoheiarita/claude/collaborators/<ユーザー名>`)
3. サイトのパスワードを、Slack の DM など別の経路で伝える (この手順書には書かない)。
4. この手順書のリンクを送る: https://github.com/ryoheiarita/claude/blob/main/HANDOFF_DESIGNER.md

外すとき: 同じ Collaborators 画面から Remove。

---

## B. デザイナー側の準備 (1 回だけ・20 分くらい)

### 1. 必要なもの
- GitHub のアカウント (無ければ https://github.com/signup で作る)
- Claude の有料プラン (Pro / Max / Team など。Claude Code が使えるもの)
- Mac (Windows でも可。違うところは ※ に書いています)

### 2. GitHub の招待を受ける
有田さんから招待が届いたら、メールのリンク、または https://github.com/ryoheiarita/claude/invitations を開いて **Accept invitation**。

### 3. Claude のデスクトップアプリを入れる
https://claude.ai/download からダウンロードしてログイン。左上の **Code** タブが Claude Code です。

### 4. Git と GitHub CLI を入れて、GitHub にログインする
「ターミナル」アプリを開いて、1 行ずつ貼り付けて Enter。

1. Git の確認 (入っていなければインストールの画面が出るので「インストール」):
   ```bash
   git --version
   ```
2. GitHub CLI を入れる。https://cli.github.com の「Download for Mac」からインストーラを入れる
   (Homebrew を使っている人は `brew install gh` でも可)。
3. GitHub にログイン:
   ```bash
   gh auth login
   ```
   質問には **GitHub.com → HTTPS → Yes (Authenticate Git) → Login with a web browser** と答え、
   表示された 8 桁のコードをブラウザに入れて承認。
4. リポジトリを手元に持ってくる (Dropbox や iCloud の外のフォルダに置く):
   ```bash
   gh repo clone ryoheiarita/claude ~/Documents/bwu-proto
   ```

※ Windows: Git は https://git-scm.com/download/win 、GitHub CLI は `winget install GitHub.cli`。
  コマンドは「Git Bash」で同じように実行。置き場所は `~/Documents/bwu-proto` で OK。

### 5. Claude Code でフォルダを開く
Claude アプリの **Code** タブ → フォルダを選ぶ → `書類 (Documents) / bwu-proto` を選ぶ。
最初にこう聞いて、Claude がルールを読めているか確かめます:

> このリポジトリでプロトを公開するときの手順とルールを、短く説明して

「docs/ に置く」「ゲートを付ける」「git pull --rebase してから push」などが返ってくれば準備完了です。

---

## C. ふだんの使い方

Code タブで `bwu-proto` フォルダを開いて、日本語で頼むだけです。`/proto-publish` と打つと公開の手順を確実に使います。

### 新しいプロトを上げる
> /proto-publish
> デスクトップの `fan_letter_proto` フォルダの HTML を、新しいプロトとしてサイトに上げて。
> フォルダ名は fan_letter、トップ一覧のタイトルは「ファンレター送信フロー」、説明は「アーティストへの手紙を書いて送るまでの 4 画面」。

### Claude のアーティファクトや Figma から作って上げる
> /proto-publish
> この Claude のアーティファクト (URL) の中身を、`docs/fan_letter/` として公開して。

> Figma のこのフレーム (URL) をもとにクリックできるプロトを作って、`docs/fan_letter/` に置いて公開して。
(Figma から作るには、Claude アプリの設定 → コネクタで Figma をつないでおく)

### 既存のプロトを直す
> `docs/fan_letter/` の 2 画面目のボタンの文言を「送る」に変えて、公開して。

### うまく出たか確かめる
Claude が最後に **公開 URL** を教えてくれます。開いて、パスワードを入れて確認してください。
反映まで 1〜2 分かかります。古い表示のままなら少し待って再読み込み。

---

## D. 守ってほしいこと (Claude にも同じルールを渡してあります)

- **自分のプロトのフォルダだけを触る。** 他の人のプロトや共有ファイルは、頼まれたとき以外変えない。トップ一覧 (`docs/index.html`) はカードを足す・直すだけ。
- **GitHub のリポジトリは公開 (Public) です。** パスワード画面はあくまで見た目の鍵で、ソースは誰でも読めます。
  個人情報・契約書・パスワードやトークン・まだ社外に出せない重要な情報は置かないでください。
- 動画など大きいファイル (50MB 超) は置かない。
- Claude が「push してよいですか」「このファイルも入れますか」と聞いてきたら、中身を見てから答える。
- 困ったら Claude に「今どういう状態?」と聞く。それでも分からなければ、勝手に消したりやり直したりせず有田さんに連絡。

## E. よくあるつまずき

| 症状 | 対処 |
|---|---|
| push で `rejected` | 他の人が先に上げただけ。Claude に「pull --rebase してからもう一度 push して」 |
| push で `Permission denied` / 403 | 招待を受けていない、またはログイン切れ。招待の Accept と `gh auth login` をやり直す |
| サイトが 404 | 反映待ち (1〜2 分)。URL のフォルダ名の綴りと、末尾の `/` を確認 |
| 画像が出ない | 画像がプロトのフォルダの外にある、またはファイル名の大文字小文字が違う (サイトでは区別される) |
| パスワード画面が出ない | ゲートの付け忘れ。Claude に「check_site.py を実行して直して」 |

## 中身 (参考)
- `CLAUDE.md` … Claude が毎回読むルール
- `.claude/skills/proto-publish/SKILL.md` … `/proto-publish` の手順
- `tools/check_site.py` … 公開前チェック (ゲート・robots の付け忘れを見つける)
- `.claude/launch.json` … ローカルで確認するためのプレビュー設定
