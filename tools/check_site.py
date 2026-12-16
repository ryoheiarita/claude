#!/usr/bin/env python3
"""プロトサイト (docs/) の公開前チェック。

すべての .html に次の 2 つが入っているかを確かめる。
  1. パスワードのゲート  <script src=".../gate.js"></script>
  2. 検索よけ            <meta name="robots" content="noindex, nofollow">
あわせて、トップ一覧 (docs/index.html) から辿れないフォルダを知らせる。

使い方:  python3 tools/check_site.py            (まだ push していない変更・新規の .html だけ)
        python3 tools/check_site.py docs/foo   (そのフォルダだけ)
        python3 tools/check_site.py --all      (docs/ 全体。既存ページには iframe 用などで
                                                ゲートを付けていないものもあるので参考程度)
問題がなければ "OK" と出て終了コード 0。
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"

# ゲートを付けなくてよいファイル (iframe の中身・素材など)。必要なら足す。
SKIP_DIRS = {"vendor", "node_modules", "assets", "fonts", "dist"}

GATE_RE = re.compile(r'<script[^>]+src="(?:\.\./)*gate\.js"', re.I)
ROBOTS_RE = re.compile(r'<meta[^>]+name="robots"[^>]+noindex', re.I)


def gate_src_ok(html: Path, text: str) -> bool:
    """gate.js への相対パスが、そのファイルの深さと合っているか。"""
    m = re.search(r'src="((?:\.\./)*)gate\.js"', text)
    if not m:
        return False
    depth = len(html.relative_to(DOCS).parts) - 1
    return m.group(1) == "../" * depth


def changed_html() -> list:
    """origin/main からの変更 + 未コミット + 未追跡 の docs/*.html。"""
    def git(*args):
        r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)
        return r.stdout.split("\n") if r.returncode == 0 else []
    names = set(git("diff", "--name-only", "origin/main", "--", "docs"))
    names |= set(git("diff", "--name-only", "HEAD", "--", "docs"))
    names |= set(git("ls-files", "--others", "--exclude-standard", "--", "docs"))
    return [ROOT / n for n in sorted(names) if n.endswith(".html") and (ROOT / n).exists()]


def main() -> int:
    args = sys.argv[1:]
    if args == ["--all"]:
        targets = [DOCS]
    elif args:
        targets = [Path(a).resolve() for a in args]
    else:
        targets = changed_html()
        if not targets:
            print("確認する変更はありません (docs/ の .html に未 push の変更なし)")
    problems = []
    for target in targets:
        files = [target] if target.is_file() else sorted(target.rglob("*.html"))
        for f in files:
            rel = f.relative_to(DOCS)
            if any(p in SKIP_DIRS for p in rel.parts):
                continue
            text = f.read_text(encoding="utf-8", errors="ignore")
            if not GATE_RE.search(text):
                problems.append(f"ゲートなし      docs/{rel}")
            elif not gate_src_ok(f, text):
                problems.append(f"ゲートのパス違い docs/{rel}  (深さに合わせて ../ の数を直す)")
            if not ROBOTS_RE.search(text):
                problems.append(f"robots なし     docs/{rel}")

    # トップ一覧から辿れないフォルダ (情報のみ)
    top = (DOCS / "index.html").read_text(encoding="utf-8")
    linked = set(re.findall(r'href="([^"/]+)/', top))
    orphans = [
        d.name for d in sorted(DOCS.iterdir())
        if d.is_dir() and d.name not in SKIP_DIRS and d.name not in linked
        and (d / "index.html").exists()
    ]

    for p in problems:
        print("NG  " + p)
    if orphans:
        print("参考: トップ一覧にカードが無いフォルダ → " + ", ".join(orphans))
    if problems:
        print(f"\n{len(problems)} 件の問題があります。直してから push してください。")
        return 1
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
