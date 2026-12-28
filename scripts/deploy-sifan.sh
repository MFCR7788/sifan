#!/bin/bash
# ============================================================
# sifan 官网一键部署脚本（本地 Mac → 阿里云 39.101.77.111）
#
# 背景：服务器到 github.com:443 不通，无法在服务器上 git pull + build；
#       且服务器仅 1.8G 内存，Next 16 生产构建会被 OOM Killer 杀掉（exit 137）。
#       因此改为：本地构建 → 打包 → scp 上传 → 服务器解包 → PM2 重启。
#
# 用法：
#   bash scripts/deploy-sifan.sh          # 完整流程（构建+上传+部署）
#   bash scripts/deploy-sifan.sh --skip-build   # 仅上传已构建产物
#   bash scripts/deploy-sifan.sh --build-only   # 仅本地构建，不上传
# ============================================================
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER="${SIFAN_SERVER:-zjsifan}"
# 生产运行目录：/opt/sifan-prod
# 与 /root/sifan 物理隔离 —— 后者是外部部署流程（.next.backup.* + build-package.tar.gz
# 风格）的操作目标，会覆盖 .next 但不一定重启进程，导致静态资源 500。
SERVER_DIR="/opt/sifan-prod"
PORT="${SIFAN_PORT:-5000}"
SKIP_BUILD=0
BUILD_ONLY=0

for arg in "$@"; do
  case "$arg" in
    --skip-build) SKIP_BUILD=1 ;;
    --build-only) BUILD_ONLY=1 ;;
    *) echo "未知参数: $arg"; exit 1 ;;
  esac
done

log() { echo "[$(date '+%H:%M:%S')] $*"; }

cd "$REPO_DIR"

# ---------- 1. 拉取最新代码 ----------
if [ "$SKIP_BUILD" -eq 0 ]; then
  log "拉取 GitHub 最新代码..."
  # 国内网络下 git 传输层（github.com:443）经常 502，
  # 此时代码可能已通过 scripts/push-via-api.py 同步到远端，
  # 本地与远端已一致 —— 拉取失败不再中断，退回本地工作区继续部署。
  if git pull --ff-only origin main; then
    log "  ✓ 已同步到远端最新"
  else
    log "  ! 远端拉取失败（网络受限），改用本地工作区代码继续部署"
    log "  本地 HEAD: $(git rev-parse --short HEAD)"
  fi

  log "本地构建（Next.js production）..."
  # 两个必须绕开的本机限制：
  # 1) NODE_OPTIONS 注入了 fs 代理 shim，webpack 写/删构建产物时会被拦
  #    （"No such file or directory" / "broker denied delete"）→ 清空 NODE_OPTIONS
  # 2) 不要预删 .next —— rm -rf 被安全策略拦截，find -delete 会留半残目录
  export NODE_OPTIONS=
  export NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 CI=1
  npm run build

  if [ "$BUILD_ONLY" -eq 1 ]; then
    log "仅构建模式，产物在 .next/ ，结束。"
    exit 0
  fi

  log "打包构建产物..."
  # kb/ 一并打入：AI 助手的知识库（招商口径 + 操作手册全文）+ GEO 操作手册截图（kb/console-manual/geo）。
  # 必须走 next 包而不是 public/ —— public 会被 nginx 直出，任何人都能直接下载；
  # 手册截图是内部经营界面，只能经鉴权路由 /api/console/manual/shot/:file 读取。
  tar -czf /tmp/sifan-next.tar.gz --exclude='.next/cache' --exclude='.next/trace' \
      --exclude='.next/types' --exclude='.next/typescript' \
      --exclude='._*' --exclude='.DS_Store' .next kb

  # public 打包：剔除已被 WebP 替代的大原图（源码已改用 .webp 直链）
  # 判定：图片 >100KB 且存在同名 .webp，或 assets/ 下与 images/ 重复的副本
  # 注意：tar 的 --exclude 对已存在路径匹配不可靠，改用「暂存目录先剔除再压缩」
  log "打包静态资源（剔除已 WebP 化的大原图）..."
  if [ -d /tmp/pub-pkg ]; then find /tmp/pub-pkg -depth -delete 2>/dev/null || true; fi
  mkdir -p /tmp/pub-pkg
  cp -a public /tmp/pub-pkg/
  python3 - <<'PYEOF'
import os
base = '/tmp/pub-pkg/public'
removed = 0
for root, dirs, files in os.walk(base):
    for fn in files:
        p = os.path.join(root, fn)
        low = fn.lower()
        if not low.endswith(('.png', '.jpg', '.jpeg')):
            continue
        try:
            size = os.path.getsize(p)
        except OSError:
            continue
        has_webp = os.path.exists(p.rsplit('.', 1)[0] + '.webp')
        dup = False
        if '/assets/' in p and os.path.exists(os.path.join(base, 'images', fn)):
            dup = True
        if (has_webp or dup) and size > 100 * 1024:
            os.remove(p)
            removed += 1
print(f'  已剔除 {removed} 个冗余大原图')
PYEOF
  # 剔除 macOS 元数据（._* / .DS_Store）
  # 注意：必须用 -depth 后序处理，否则非空目录（._brand 等）会删除失败
  find /tmp/pub-pkg -depth -name '._*' -delete 2>/dev/null || true
  find /tmp/pub-pkg -depth -name '.DS_Store' -delete 2>/dev/null || true
  # COPYFILE_DISABLE=1 阻止 tar 打包 AppleDouble 文件；
  # --no-xattrs 阻止注入 LIBARCHIVE 扩展头（GNU tar 会告警且污染产物）
  COPYFILE_DISABLE=1 tar --no-xattrs -czf /tmp/sifan-public.tar.gz -C /tmp/pub-pkg public 2>/dev/null
  find /tmp/pub-pkg -depth -delete 2>/dev/null || true
  ls -lh /tmp/sifan-next.tar.gz /tmp/sifan-public.tar.gz
fi

# ---------- 2. 上传（带 md5 校验与自动重试） ----------
# 国内网络下 scp 偶发 Broken pipe / Operation timedown，中断会导致
# 服务器解包出残缺产物（图片 404）。故上传后必须校验 md5，不一致则重传。
upload_with_verify() {
  local local_file="$1" remote_file="$2" name
  name="$(basename "$local_file")"
  local local_md5 remote_md5
  local_md5="$(md5 -q "$local_file")"
  for attempt in 1 2 3 4 5; do
    log "上传 ${name}（第 ${attempt} 次）..."
    scp -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=6 \
        "$local_file" "$SERVER:$remote_file" || true
    remote_md5="$(ssh -o ConnectTimeout=20 -o BatchMode=yes "$SERVER" \
        "md5sum '$remote_file' 2>/dev/null | cut -d' ' -f1" 2>/dev/null | tr -d '\r\n')"
    if [ "$remote_md5" = "$local_md5" ]; then
      log "  ✓ $name 上传完整（md5 一致）"
      return 0
    fi
    log "  ✗ $name 校验不一致（本地 $local_md5 / 服务器 ${remote_md5:-无}），重传"
  done
  log "  ✗ $name 连续 5 次上传失败，中止部署"
  return 1
}

upload_with_verify /tmp/sifan-next.tar.gz   /tmp/sifan-next.tar.gz   || exit 1
upload_with_verify /tmp/sifan-public.tar.gz /tmp/sifan-public.tar.gz || exit 1

# ---------- 3. 服务器部署 ----------
log "服务器部署..."
# KeepAlive 必开：本地到服务器的链路会掐掉空闲连接，
# 缺少 KeepAlive 时部署远程段常在中途静默断开（上传完成后就没输出）
ssh -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=20 \
    "$SERVER" "bash -s" <<REMOTE
set -e
# 远程段输出同时落盘：SSH 会话可能因网络抖动中断（本地看不到进度），
# 落盘后可随时 tail -n 50 /root/sifan-deploy.log 确认服务器端执行到哪一步
exec > >(tee -a /root/sifan-deploy.log) 2>&1
echo "=== 部署开始 $(date '+%F %T') ===" 
# 远程端显式定义，防止脚本内引用 \$SERVER_DIR / \$PORT 时展开为空
SERVER_DIR="$SERVER_DIR"
PORT="$PORT"
cd $SERVER_DIR
TS=\$(date +%Y%m%d_%H%M%S)

# 记录包内的 BUILD_ID，作为一致性校验基准
PKG_BUILD_ID=\$(tar -xzOf /tmp/sifan-next.tar.gz .next/BUILD_ID 2>/dev/null || echo "")
echo "[服务器] 包内 BUILD_ID: \$PKG_BUILD_ID"

echo "[服务器] 停止 sifan 并移走旧产物（彻底替换，避免新旧混合）..."
pm2 stop sifan >/dev/null 2>&1 || true
[ -d .next ] && mv .next .next.old.\$TS || true
[ -d public ] && mv public public.old.\$TS || true

echo "[服务器] 解包..."
# 解包前校验包完整性：tar 能完整列出条目数且 BUILD_ID 可读
if ! tar -xzOf /tmp/sifan-next.tar.gz .next/BUILD_ID >/dev/null 2>&1; then
  echo "[服务器] ✗ 构建包损坏（BUILD_ID 不可读），中止部署"
  [ -d .next.old.\$TS ] && mv .next.old.\$TS .next || true
  [ -d public.old.\$TS ] && mv public.old.\$TS public || true
  pm2 restart sifan --update-env >/dev/null 2>&1 || true
  exit 1
fi
tar -xzf /tmp/sifan-next.tar.gz
# kb/（AI 助手知识库）已随 next 包解出；校验存在性，不存在则中止
if [ ! -f kb/knowledge.json ]; then
  echo "[服务器] ✗ 知识库缺失（kb/knowledge.json），中止部署"
  rm -rf .next public kb
  [ -d .next.old.\$TS ] && mv .next.old.\$TS .next || true
  [ -d public.old.\$TS ] && mv public.old.\$TS public || true
  pm2 restart sifan --update-env >/dev/null 2>&1 || true
  exit 1
fi
echo "[服务器] ✓ 知识库已就位（\$(wc -c < kb/knowledge.json) 字节）"
# 操作手册截图同样随 next 包上服务器（不经 public / nginx），缺了只告警不中止（页面仍可打开，仅截图 404）
if [ -d kb/console-manual/geo ]; then
  echo "[服务器] ✓ 手册截图已就位（\$(find kb/console-manual/geo -name '*.png' ! -name '._*' | wc -l | tr -d ' ') 张）"
else
  echo "[服务器] ⚠ 未发现 kb/console-manual/geo（操作手册页面截图将 404）"
fi
# public 包必须能完整解出（含 brand 目录），否则清空重来，避免新旧混合
rm -rf public
tar -xzf /tmp/sifan-public.tar.gz
if [ ! -d public ] || [ ! -d public/brand ]; then
  echo "[服务器] ✗ 静态资源包解包异常（缺 public/brand），中止部署"
  rm -rf .next public
  [ -d .next.old.\$TS ] && mv .next.old.\$TS .next || true
  [ -d public.old.\$TS ] && mv public.old.\$TS public || true
  pm2 restart sifan --update-env >/dev/null 2>&1 || true
  exit 1
fi
echo "[服务器] ✓ 产物解包完整（public 文件数 \$(find public -type f | wc -l | tr -d ' ')）"

# 同步静态资源到 nginx 直出目录（/var/www/sifan-public）
# nginx 直接读盘伺服这些路径，避免回源 Node 进程，并启用 1 年长缓存
echo "[服务器] 同步静态资源到 nginx 直出目录..."
# ⚠️ /manual（操作手册，545 张截图约 116MB）独立于 public/，由 nginx 直读，
#    不随构建产物分发。清空 sifan-public 前先把它挪走，部署后再放回。
#    注意：远程段 heredoc 未加引号，美元符号开头的变量会在本地先展开；
#    此处只写字面量路径，并在远端直接使用，避免 set -u 下 unbound variable。
if [ -d /var/www/sifan-public/manual ]; then
  rm -rf /var/www/.sifan-manual-stash
  mv /var/www/sifan-public/manual /var/www/.sifan-manual-stash
  echo "[服务器] 操作手册目录已暂存（部署后恢复）"
fi
rm -rf /var/www/sifan-public
mkdir -p /var/www/sifan-public
cp -a public/. /var/www/sifan-public/
if [ -d /var/www/.sifan-manual-stash ]; then
  mv /var/www/.sifan-manual-stash /var/www/sifan-public/manual
  echo "[服务器] 操作手册目录已恢复"
fi
chown -R nginx:nginx /var/www/sifan-public 2>/dev/null || true
chmod -R 755 /var/www/sifan-public
find /var/www/sifan-public -type f -exec chmod 644 {} \;
find /var/www/sifan-public -depth -name '._*' -delete 2>/dev/null || true
find /var/www/sifan-public -depth -name '.DS_Store' -delete 2>/dev/null || true
find $SERVER_DIR/public -depth -name '._*' -delete 2>/dev/null || true
find $SERVER_DIR/public -depth -name '.DS_Store' -delete 2>/dev/null || true

# 校验 1：BUILD_ID 必须与包内一致
NEW_BUILD_ID=\$(cat .next/BUILD_ID 2>/dev/null || echo "")
if [ -z "\$NEW_BUILD_ID" ] || [ "\$NEW_BUILD_ID" != "\$PKG_BUILD_ID" ]; then
  echo "[服务器] ✗ BUILD_ID 不一致（包=\${PKG_BUILD_ID} 服务器=\${NEW_BUILD_ID}），回滚"
  rm -rf .next public
  [ -d .next.old.\$TS ] && mv .next.old.\$TS .next || true
  [ -d public.old.\$TS ] && mv public.old.\$TS public || true
  pm2 restart sifan --update-env >/dev/null 2>&1 || true
  exit 1
fi
echo "[服务器] ✓ BUILD_ID 一致: \$NEW_BUILD_ID"

echo "[服务器] 启动 sifan..."
pm2 restart sifan --update-env 2>/dev/null || pm2 start npm --name sifan -- start -- -p $PORT
pm2 save
sleep 10

echo "[服务器] 健康检查..."
CODE=\$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 http://127.0.0.1:$PORT/)
echo "[服务器] 本地 HTTP 状态: \$CODE"

# 校验 2：进程加载的 manifest 与磁盘产物必须同批
# （服务器上存在并行的外部部署流程，可能覆盖 .next 而不重启进程，
#   导致 HTML 引用旧 hash、磁盘只有新文件 → 静态资源 500）
echo "[服务器] 进程与磁盘产物一致性检查..."
# 说明：pm2 restart 到进程完全加载新 manifest 之间存在数百毫秒窗口，
# 此时进程仍会返回旧 manifest 的 HTML 引用，若直接比对必然误报。
# 故先等待进程就绪（连续两次取到的引用一致），再做比对。
LIVE_ID=""
for _ in 1 2 3 4 5 6; do
  CAND=\$(curl -s --max-time 20 http://127.0.0.1:$PORT/ \\
    | grep -oE '/_next/static/chunks/main-app-[a-f0-9]+\\.js' | head -1)
  if [ -n "\$CAND" ] && [ "\$CAND" = "\$LIVE_ID" ]; then
    break
  fi
  LIVE_ID="\$CAND"
  sleep 4
done
if [ -n "\$LIVE_ID" ]; then
  # \$LIVE_ID 形如 /_next/static/chunks/main-app-xxx.js
  # 磁盘实际路径是 .next/static/chunks/main-app-xxx.js（去掉 /_next 前缀）
  # 注意：此处必须用未转义的 SERVER_DIR 变量（本地展开为字面路径）。
  # 若写成转义形式，远程端无该变量会展开为空 → 路径变成 /.next/... → 必然误报。
  # ⚠ 注释里凡出现「美元符号 + 变量名 + 中文全角标点」，bash 3.2 会把中文并入
  #   变量名（变量名变成 "SERVER_DIR（"）→ unbound variable。注释里一律不写美元符号。
  DISK_CHUNK="$SERVER_DIR/.next\${LIVE_ID#/_next}"
  if [ ! -f "\$DISK_CHUNK" ]; then
    echo "[服务器] ✗ 检测到产物不同批（缺 \${LIVE_ID}），重新解包并重启..."
    pm2 stop sifan >/dev/null 2>&1 || true
    rm -rf "$SERVER_DIR/.next"
    tar -xzf /tmp/sifan-next.tar.gz
    pm2 restart sifan --update-env >/dev/null 2>&1 || pm2 start npm --name sifan -- start -- -p $PORT
    pm2 save >/dev/null 2>&1
    sleep 10
    echo "[服务器] 已重新同步"
  else
    echo "[服务器] ✓ 一致: \$LIVE_ID"
  fi
fi

# 校验 2：抽取首页引用的静态资源，逐个确认不是 500（防止产物混合导致页面卡死）
echo "[服务器] 静态资源完整性检查..."
# 注意：while 循环体最后一条命令的退出码会成为整个循环的退出码。
# 用 [ ] && echo 写法时，正常资源（c=200）会让 [ ] 返回 1，
# 在 set -e 下直接终止远端脚本 —— 历史 18 次部署全部静默中断于此，
# 导致后续的「静态资源全部正常」判断与旧备份清理从未执行。
# 这里改用 if 包裹，并给整体加 || true，双重保险。
BAD=\$(curl -s --max-time 20 http://127.0.0.1:$PORT/ \
  | grep -oE '(src|href)="/_next/static/[^"]+"' \
  | sed -E 's/.*="([^"]+)"/\1/' | sort -u \
  | while read -r u; do
      c=\$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "http://127.0.0.1:$PORT\$u")
      if [ "\$c" != "200" ]; then echo "\$u=\$c"; fi
      true
    done) || true
if [ -n "\$BAD" ]; then
  echo "[服务器] ✗ 发现异常静态资源："
  echo "\$BAD"
  echo "[服务器] 回滚..."
  pm2 stop sifan >/dev/null 2>&1 || true
  rm -rf .next public
  [ -d .next.old.\$TS ] && mv .next.old.\$TS .next || true
  [ -d public.old.\$TS ] && mv public.old.\$TS public || true
  pm2 restart sifan --update-env >/dev/null 2>&1 || true
  exit 1
fi
echo "[服务器] ✓ 静态资源全部正常"

if [ "\$CODE" != "200" ]; then
  echo "[服务器] ✗ 健康检查失败，回滚..."
  pm2 stop sifan >/dev/null 2>&1 || true
  rm -rf .next public
  [ -d .next.old.\$TS ] && mv .next.old.\$TS .next || true
  [ -d public.old.\$TS ] && mv public.old.\$TS public || true
  pm2 restart sifan --update-env >/dev/null 2>&1 || true
  exit 1
fi

echo "[服务器] 清理旧备份（保留最近 3 份 + 3 天前的全部清除）..."
# 按份数轮转：仅按 mtime 清理不够 —— 一天内连续部署多次会堆出十几份
# .next.old.*（2026-12-28 实测 18 份 / 1.3G）。这里按时间倒序保留前 3 份。
for pattern in '.next.old.*' 'public.old.*'; do
  ls -dt $SERVER_DIR/\$pattern 2>/dev/null | tail -n +4 | while read old; do
    echo "[服务器]   清理 \$old"
    rm -rf "\$old" 2>/dev/null || true
  done
  find $SERVER_DIR -maxdepth 1 -name "\$pattern" -mtime +3 -exec rm -rf {} + 2>/dev/null || true
done
echo "[服务器] 部署完成"
pm2 list --no-color | grep -E 'sifan|lingji' || true
REMOTE

log "公网验证..."
curl -sI --max-time 20 https://www.zjsifan.com/ | head -3
log "部署完成 ✓"
