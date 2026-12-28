#!/usr/bin/env python3
"""
把本地 commit 推到 GitHub（绕过 git 传输层）

背景：国内网络下 github.com:443 走代理会 502，但 api.github.com 稳定。
因此用 GitHub REST API 复刻一个 commit：
  POST /git/blobs  → 每个变更文件的 blob
  POST /git/trees  → 以远端 base_tree 为基底合并变更
  POST /git/commits→ 以远端 base commit 为父提交
  PATCH /git/refs  → 移动 main 指针

关键：author/committer 的时间必须写成「账号时区(+0800)」的 ISO 形式，
      且 message / tree / parents 都与本地一致 —— 这样 API 建出来的 commit
      与本地 commit 的 SHA 完全相同，push 后本地与远端自然对齐。

用法：python3 scripts/push-via-api.py [--dry-run]
"""
import base64
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

REPO = "MFCR7788/sifan"
BRANCH = "main"
API = f"https://api.github.com/repos/{REPO}"
TOKEN = os.environ.get("GITHUB_TOKEN") or (
    subprocess.run(
        ["gh", "auth", "token"], capture_output=True, text=True, check=True
    ).stdout.strip()
)
DRY = "--dry-run" in sys.argv


def api(method, path, payload=None, retries=4):
    url = path if path.startswith("http") else API + path
    data = json.dumps(payload).encode() if payload is not None else None
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(
            url,
            data=data,
            method=method,
            headers={
                "Authorization": f"Bearer {TOKEN}",
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "sifan-push-script",
                "Content-Type": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                return json.loads(resp.read().decode() or "{}")
        except urllib.error.HTTPError as e:
            body = e.read().decode()[:400]
            if e.code in (502, 503, 504) and attempt < retries:
                wait = attempt * 3
                print(f"  ! HTTP {e.code}，{wait}s 后重试 ({attempt}/{retries})")
                time.sleep(wait)
                continue
            raise SystemExit(f"HTTP {e.code} {method} {path}\n{body}")
        except Exception as e:  # 网络抖动
            if attempt < retries:
                wait = attempt * 3
                print(f"  ! 网络异常 {e}，{wait}s 后重试 ({attempt}/{retries})")
                time.sleep(wait)
                continue
            raise


def git(*args):
    return subprocess.run(
        ["git", "-C", REPO_DIR, *args], capture_output=True, text=True
    ).stdout.strip()


REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------- 读取本地 commit ----------
# 默认推 HEAD；本地领先远端多个 commit 时，用 --commit <sha> 逐个依次推送
TARGET = "HEAD"
if "--commit" in sys.argv:
    i = sys.argv.index("--commit")
    if i + 1 >= len(sys.argv):
        sys.exit("✗ --commit 需要跟一个 sha")
    TARGET = sys.argv[i + 1]

sha = git("rev-parse", TARGET)
parent = git("rev-parse", f"{TARGET}^")
tree = git("rev-parse", f"{TARGET}^{{tree}}")
message = subprocess.run(
    ["git", "-C", REPO_DIR, "cat-file", "commit", TARGET],
    capture_output=True,
    check=True,
).stdout.split(b"\n\n", 1)[1].decode("utf-8")
author_name = git("log", "-1", "--format=%an", TARGET)
author_email = git("log", "-1", "--format=%ae", TARGET)
author_date = git("log", "-1", "--format=%aI", TARGET)  # 已含 +08:00 偏移
committer_name = git("log", "-1", "--format=%cn", TARGET)
committer_email = git("log", "-1", "--format=%ce", TARGET)
committer_date = git("log", "-1", "--format=%cI", TARGET)

# ---------- 变更文件清单 ----------
changed = []
raw = git("diff", "--name-status", f"{TARGET}^", TARGET)
for line in raw.splitlines():
    if not line.strip():
        continue
    parts = line.split("\t")
    status = parts[0]
    path = parts[-1]
    changed.append((status, path))

print(f"本地 commit : {sha}")
print(f"父提交      : {parent}")
print(f"变更文件    : {len(changed)}")
for s, p in changed:
    print(f"   {s}  {p}")

# ---------- 远端基线 ----------
ref = api("GET", f"/git/ref/heads/{BRANCH}")
remote_sha = ref["object"]["sha"]
print(f"\n远端 main   : {remote_sha}")

if remote_sha == sha:
    print("✓ 远端已是最新，无需推送")
    sys.exit(0)

if remote_sha != parent:
    raise SystemExit(
        f"✗ 远端与本地父提交不一致（远端 {remote_sha} vs 父 {parent}），"
        "不能安全快进，请先人工核对"
    )

base_tree = api("GET", f"/git/commits/{remote_sha}")["tree"]["sha"]
print(f"远端基线树  : {base_tree}")

if DRY:
    sys.exit(0)

# ---------- 1. 上传 blobs ----------
entries = []
for status, path in changed:
    # 删除：tree 条目 sha 传 null 即从树中移除该路径，无需上传 blob
    if status.startswith("D"):
        entries.append(
            {
                "path": path,
                "mode": "100644",
                "type": "blob",
                "sha": None,
            }
        )
        print(f"  - 删除 {path}")
        continue

    # 内容必须取自该 commit 自身（TARGET:path），不能读工作区文件：
    # 工作区是 HEAD 的状态，推历史 commit 时会把后续提交的改动混进来，导致远端 SHA 与本地不一致。
    content = subprocess.run(
        ["git", "-C", REPO_DIR, "show", f"{TARGET}:{path}"],
        capture_output=True,
        check=True,
    ).stdout
    blob = api(
        "POST",
        "/git/blobs",
        {"content": base64.b64encode(content).decode(), "encoding": "base64"},
    )
    # 文件模式必须取 git 索引里的真实值（可执行脚本是 100755，
    # 硬编码 100644 会让远端 tree 与本地 tree 的 SHA 不一致）
    mode = git("ls-files", "-s", "--", path).split()[0]
    entries.append(
        {
            "path": path,
            "mode": mode,
            "type": "blob",
            "sha": blob["sha"],
        }
    )
    print(f"  ✓ blob {path} ({mode}) → {blob['sha'][:10]}")

# ---------- 2. 构造 tree ----------
new_tree = api(
    "POST",
    "/git/trees",
    {"base_tree": base_tree, "tree": entries},
)["sha"]
print(f"\n新 tree     : {new_tree}")

# ---------- 3. 建 commit ----------
commit = api(
    "POST",
    "/git/commits",
    {
        "message": message,
        "tree": new_tree,
        "parents": [remote_sha],
        "author": {
            "name": author_name,
            "email": author_email,
            "date": author_date,
        },
        "committer": {
            "name": committer_name,
            "email": committer_email,
            "date": committer_date,
        },
    },
)
new_sha = commit["sha"]
print(f"新 commit   : {new_sha}")

if new_sha == sha:
    print("✓ API 生成的 commit 与本地 SHA 完全一致（无冲突）")
else:
    print(f"⚠ API commit {new_sha} 与本地 {sha} 不同 —— 两者内容等价但元数据有细微差异")
    print("  推送后本地需执行：git reset --soft origin/main && git commit --amend --no-edit")

# ---------- 4. 移动分支指针 ----------
api("PATCH", f"/git/refs/heads/{BRANCH}", {"sha": new_sha, "force": False})
print(f"\n✓ 已推送，远端 main = {new_sha}")
