# 性能第二批 · 静态资源清理补充证据（2026-12-29）

对应评审意见「需要补的证据」与「必须修 P1-1」。commit `646f9da` 删除了 `public/` 下
**114 个**「源码扫描零引用」的静态资源（清单见同目录 `perf-batch2-deleted-assets.txt`）。
源码扫描已由评审人独立复核，本文补上其余三类证据：

1. 数据库动态内容是否仍引用这些路径（连生产库核对）
2. nginx 访问日志（服务器保留的全部日志）是否访问过这些路径
3. 清理版本上线后的 404 / 旧路径可访问性复查

另外记录「内部经营截图移出 public」这项 P1 整改的验证结果（第 5 节）。

---

## 1. 删除清单与复现方式

```bash
# 114 个文件（public/ → URL 形态，去掉前导 /）
git diff --name-status 646f9da^ 646f9da \
  | awk '$1=="D"{print $2}' | grep '^public/' | sed 's#^public/##' \
  | sort > docs/perf-batch2-deleted-assets.txt
```

| 类别 | 数量 | 说明 |
|---|---:|---|
| 大原图（`images/`、`assets/` 下 5–7MB 的 png） | 多数 | 源码已改用同名 `.webp` 或 next/image |
| 被 webp 替代的原 jpg/png（证照、LOGO、客服码等） | 若干 | 对应 `.webp` 保留，线上页面只引用 `.webp` |
| `public/console-manual/geo/*.png`（18 张） | 18 | **本轮 P1-1 移交**到 `kb/console-manual/geo/`，不再计入上表（上表是 646f9da 的快照） |

保留但曾被列入候选的：`public/小超人.webp`（nginx 日志有真实访问）、`public/brand/favicon-gold.png`
（品牌白名单）等，未在本次删除范围内。

---

## 2. 数据库引用核对（生产库）

复核脚本已入库：`scripts/audit-public-asset-refs.cjs`（只读；默认读 `.env.production` 的
`DATABASE_URL`，`--local` 改读本机环境）。做法：

1. 从 `git diff 646f9da^ 646f9da` 取 114 条删除路径，构造 `%路径%` 模式；
2. 枚举 `public` schema 全部 `text / varchar / jsonb` 列；
3. 每张表一条 `UNION ALL` 查询统计各列命中数（`col::text LIKE ANY($1)`）；
4. 对 `content_assets` / `resources` / `knowledge_base` 额外输出总行数与命中详情。

执行结果（2026-12-29 01:0x，生产 RDS `cp-cute-mist-247e1363…/Database_1767516520571`）：

```text
目标库：postgresql://***@cp-cute-mist-247e1363.pg2.aidap-global.cn-beijing.volces.com:5432/Database_1767516520571
已删除资源清单：114 条（来自 commit 646f9da）

=== 全库文本列扫描：31 张表 / 229 个 text·varchar·jsonb 列（0 命中的表/列不打印）===
  （全表 text/varchar/jsonb 列命中数均为 0：无任何已删除路径残留引用）

=== 重点表核对 ===
  content_assets: 0 行；命中 无（0）
  resources: 6 行；命中 无（0）
  knowledge_base: 1 行；命中 无（0）
```

结论：**生产库没有任何一处文本/jsonb 字段还存着 114 个已删除路径**。
（`resources` 6 行、`knowledge_base` 1 行逐列核对同样 0 命中。）

复核命令：

```bash
node scripts/audit-public-asset-refs.cjs            # 生产库（读 .env.production）
# 或对本机测试库：
DATABASE_URL="${DATABASE_URL:-postgresql://aplle@127.0.0.1:5432/sifan_dev}" \
  node scripts/audit-public-asset-refs.cjs --local
```

---

## 3. nginx 访问统计（服务器保留的全部日志）

服务器日志保留：`/var/log/nginx/access.log` + 滚动归档 `access.log-20261219.gz … 20261228`
共 **11 份**（2026-12-19 → 2026-12-29 01:2x 复查时刻）。

扫描方式：把 114 条删除路径分别按「原样」与「URL 编码」两种形态落到 `/tmp/del-plain.txt` /
`/tmp/del-enc.txt`，对全部日志 `zgrep -F -f`（固定字符串、不解释正则）：

```bash
# 原样（如 assets/1.png）
zgrep -F -f /tmp/del-plain.txt /var/log/nginx/access.log* | wc -l          # → 1
# URL 编码（如 _next/image?url=%2Fassets%2Fimage-4.png，匹配 next/image 优化链接）
zgrep -F -f /tmp/del-enc.txt  /var/log/nginx/access.log* | wc -l          # → 18
```

### 3.1 原样形态：1 条（且为 301）

```text
66.249.64.32 [29/Dec/2026:00:24:33] "GET /assets/KF.png" 301   # Googlebot 抓旧链接
```

- 时间 00:24:33，在清理版本首次上线（2026-12-29 00:58）**之前**；
- 状态 301（重定向，无图片正文下发），非 200。

### 3.2 URL 编码形态：18 条（全部为 `/_next/image` 优化链接）

| 被请求的原始路径（已删除） | 次数 | 状态 | 备注 |
|---|---:|---|---|
| `images/franchise-license.jpg` | 9 | 200 | 这是**旧 `.jpg`**；线上页面早已引用 `.webp`，属旧页面缓存/爬虫的旧链接 |
| `images/value-added-telecom-license.jpg` | 2 | 200 | 同上，线上页面引用 `.webp` |
| `assets/image-4.png` | 2 | 400 | 文件已不存在，next/image 优化器返回 400 |
| `images/1.png` `2.png` `3.png` `5.png` `6.png` | 各 1（共 5） | 400 | 同上 |

- 18 条全部发生在 **2026-12-28 16:55 之前**（最晚一条 `28/Dec/2026:16:55:10`）；
- 按时间过滤 **清理版本上线后（≥ 29/Dec/2026:00:58:00）命中为 0**：

```bash
zgrep -F -f /tmp/del-plain.txt /var/log/nginx/access.log* | awk '$4 >= "[29/Dec/2026:00:58:00"' | wc -l   # 0
zgrep -F -f /tmp/del-enc.txt  /var/log/nginx/access.log* | awk '$4 >= "[29/Dec/2026:00:58:00"' | wc -l   # 0
```

### 3.3 线上页面现状复核

抽查 6 个主要页面（`/`、`/qualifications`、`/contact`、`/tool/cover-generator`、`/products`、`/franchise`）
当前 HTML，不再出现任何 `/(images|assets)/*.png|jpg` 位图引用（证照、LOGO、客服码均已使用 `.webp`）。

结论：**114 个删除路径中，无任何一条在上线后被真实访问；上线前的少量旧链接访问不会造成页面破图**
（旧 `.jpg` 仍有 `.webp` 同图在役，线上页面只引 `.webp`）。

---

## 4. 上线后复查（2026-12-29 01:23 评审整改版部署，BUILD_ID `cWljn8Xoyck50M6Jg9ysu`）

| 检查项 | 命令 / 位置 | 结果 |
|---|---|---|
| 旧手册截图静态路径是否已下线 | `curl -o /dev/null -w '%{http_code}' https://www.zjsifan.com/console-manual/geo/01-page-overview.png` | `404` |
| nginx 直出目录无残留 | `ls /var/www/sifan-public/console-manual`、`ls /opt/sifan-prod/public/console-manual` | 均 `No such file or directory` |
| 生产 `public/` 已无手册截图 | `ls /opt/sifan-prod/public` | `assets brand images llms.txt`（+ 无 console-manual） |
| 截图鉴权路由（未登录） | `curl https://www.zjsifan.com/api/console/manual/shot/01-page-overview.png` | `401 {"error":"请先登录"}` |
| 截图随部署包上服务器 | `ls /opt/sifan-prod/kb/console-manual/geo \| wc -l` | `18` |
| sitemap 16 条路由全量 | 逐条 `curl` | 全部 `200` |
| 部署后 nginx 非 200 | `awk '$4 >= "[29/Dec/2026:01:23:00" && $9 != 200' access.log` | 仅本轮自测（旧路径 404、截图 401）+ 扫描器 301/400，无本站资源 404 |
| 上线后约 40 分钟（00:58–01:35）被删路径访问 | 第 3.2 节过滤命令 | `0` |

### 24 小时复查待办（上线满 24h 执行，结果追加到本节）

```bash
ssh zjsifan '
  echo "--- 被删路径 24h 内命中（应为 0 或仅 301/400）---"
  zgrep -F -f /tmp/del-plain.txt /var/log/nginx/access.log* | awk "\$4 >= \"[29/Dec/2026:01:23:00\"" | wc -l
  zgrep -F -f /tmp/del-enc.txt  /var/log/nginx/access.log* | awk "\$4 >= \"[29/Dec/2026:01:23:00\"" | wc -l
  echo "--- 旧手册截图路径是否有人访问（应为 0 或 404） ---"
  zgrep -F "/console-manual" /var/log/nginx/access.log* | awk "{print \$7, \$9}" | sort | uniq -c
  echo "--- 新的 404 热点路径（扫描器之外） ---"
  awk "\$4 >= \"[29/Dec/2026:01:23:00\" && \$9 == 404 {print \$7}" /var/log/nginx/access.log | sort | uniq -c | sort -rn | head -20
'
```

---

## 5. 补充：内部经营截图移出 public（P1-1）验证结果

commit `762b83a`：18 张 GEO 中台操作手册截图从 `public/console-manual/geo/` 移至
`kb/console-manual/geo/`（`kb/` 被 `.gitignore` 忽略、不入库；随部署 next 包上服务器），
新增鉴权路由 `GET /api/console/manual/shot/:file`（`requireOps` + 文件名白名单 +
`Cache-Control: private, no-store` + `X-Content-Type-Options: nosniff`），手册页改
`unoptimized` 直连该路由，`robots.txt` 补 `Disallow: /console-manual`。

本地（`next start -p 5057`，测试库 `sifan_dev`）：

| 场景 | 结果 |
|---|---|
| 旧静态路径 `/console-manual/geo/01-page-overview.png` | `404` |
| 截图路由未登录 | `401 {"error":"请先登录"}` |
| 截图路由会员（member） | `403 {"error":"需要运营及以上角色"}` |
| 截图路由运营（ops）/ 管理员（admin） | `200 image/png`（342,820 字节，2160×1500），响应头 `cache-control: private, no-store`、`x-content-type-options: nosniff` |
| 非白名单文件名 `xx.txt` / 路径穿越 `..%2Fkb%2Fknowledge.json` | `404 {"error":"文件不存在"}` |
| 白名单内但不存在 `99-nope.png` | `404 {"error":"截图不存在"}` |
| 手册页（ops）HTML | 200，18 处图片指向 `/api/console/manual/shot/*.png`，不再出现 `/console-manual/geo` |

生产：旧路径 404、截图路由未登录 401（见第 4 节）；`robots.txt` 已含 `Disallow: /console-manual`。

> 风险确认（按「已泄露」处理）：`public/console-manual/geo/*.png` 从 commit `4df420e` 起曾进入
> public 仓库并部署为直出静态文件，历史无法真正抹除；截图内容为 GEO 评分规则、词库权重、
> 引用率与探测模型配置等内部经营界面。本轮已切断继续公开，历史暴露面需业务侧评估是否调整
> 词库/权重口径（详见本轮汇报的「已泄露评估建议」）。
