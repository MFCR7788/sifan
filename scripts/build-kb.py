#!/usr/bin/env python3
"""
重建 AI 助手知识库（kb/knowledge.json）

知识库 = 招商加盟口径 + 《新零售V3操作手册》全文
AI 助手（/api/assistant）按用户问题从手册里检索相关章节注入提示词。

用法：
  python3 scripts/build-kb.py                 # 生成并校验
  python3 scripts/build-kb.py --check         # 只校验现有知识库
  python3 scripts/build-kb.py --src <目录>    # 指定手册源数据目录

源数据（默认）：
  MANUAL_SRC=/Users/aplle/WorkBuddy/办公效率/新零售V3手册配图
  需含 index.json（页面→图片映射）与 blocks_v3.json（各页正文块）
  目录树：kb-src/catalog_tree.json（随仓库入库）

输出：
  kb/knowledge.json —— 不入库（仓库为 public），由 deploy-sifan.sh 随 next 包同步到服务器
"""
import argparse, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)

DEFAULT_SRC = "/Users/aplle/WorkBuddy/办公效率/新零售V3手册配图"
TREE = os.path.join(REPO, "kb-src", "catalog_tree.json")
OUT = os.path.join(REPO, "kb", "knowledge.json")

# ── 招商加盟知识（口径统一自《浙江思杋服饰有限公司 · 运营模式及公司简介 V2.1》P08–P10、P13）──
FRANCHISE = """# 品牌与主体
- 公司主体：浙江思杋服饰有限公司；品牌：路耐 LUNAI；标语「山高路远·一件路耐」
- 品牌结构：一个主品牌（路耐 LUNAI），下设路耐少年（校服）、路耐户外（冲锋衣/户外）两条产品系列
- 成立与沿革：2018 思美杋 → 2020 魔法超人 → 2024 品牌升级 → 2026 路耐 LUNAI
- 总部地址：浙江省杭州市滨江区滨康路春风园区6幢1楼路耐
- 加盟/商务热线：400-0678-558；邮箱 229888777@qq.com；工作时间：周一至周五 9:00-18:00
- 特许经营备案号：1330100112500649；ICP：浙 B2-20250051
- 资质：杭州滨江区高新技术企业认定；抖音企业号官方服务商

# 商业模式：店中店（抽佣分销）
- 合作模式：店中店（抽佣分销）。渠道方出场地与收银系统，品牌方出品牌、标准与人员
- 抽佣点位：8–10%
- 零加盟费：不收加盟费，也不收首批货款
- 免固定租金：门店嵌入渠道方卖场，固定租金全免；库存与卖场共用
- 营业员：品牌方自配 2 人
- 收银结算：走渠道方收银系统
- 会员：100 元 = 100 积分

# 50 ㎡ 双品类单店模型
- 场地：50 ㎡ 双品类卖场（店中店模式）
- 编制：2 人
- 经营策略：错峰主推（开学季主推校服，秋冬主推户外）
- 积分闭环：会员积分体系打通线下门店与线上商城

# 单店经济模型（月度）
| 档位 | 月销售额 | 毛利率 | 毛利 | 渠道抽佣 | 人工 | 净利 | 结论 |
|---|---|---|---|---|---|---|---|
| 保守档 | 80,000 | 38% | 30,400 | 7,200 | 13,000 | 3,200 | 临界 |
| 常规档 | 130,000 | 42% | 54,600 | 11,700 | 15,000 | 18,900 | 8 个月回本 |
| 目标档 | 180,000 | 44% | 79,200 | 16,200 | 17,000 | 35,500 | 6 个月回本 |
| 乐观档 | 220,000 | 45% | 99,000 | 19,800 | 19,000 | 48,200 | 5 个月回本 |
注：以上为不同经营情景下的测算，实际以门店所在渠道与经营情况为准。

# 渠道矩阵（已落地合作）
- 浙江新华书店体系：店中店（抽佣 8–10%），桐庐试点已落地
- 河北新华书店体系：店中店（抽佣 8–10%），模式已跑通
- 社区联营网点：联营加盟，300+ 社区联营网点
- K12 学校 / 教育机构：机构直供 · 长期订单，常态化合作
- 线上自营：6 总号 + 4 系列号，全域电商 + 直播 + 本地生活

# 区域公司制（3 人编制）
- 区域负责人：拓展与渠道关系
- 门店督导：人员与陈列督导
- 内容运营：本地内容与团购投放

# 加盟流程（4 步）
1. 咨询了解：拨打加盟热线 400-0678-558
2. 书面授权：先授权、后投放，签署渠道授权协议后启动对外投放
3. 落地筹备：按开学季与秋冬主推节点排布开店批次，区域公司对接
4. 开业运营：人员与陈列督导到位，开学季与秋冬双节点接力主推

# 加盟政策
- 区域保护：同一区域由区域公司统一拓展与督导，门店之间互相导流而非互相竞争
- 零加盟费：店中店为抽佣分销模式，不收加盟费，也不收首批货款
- 免固定租金：门店嵌入渠道方卖场，固定租金全免；库存与卖场共用
- 长期支持：区域公司 3 人编制全程护航，从开业筹备到日常督导

# 品牌支持
- 品牌与标准输出：路耐输出版型、面料、工艺与质量标准，一次研发双品类共享
- 督导体系：区域公司 3 人编制，人员与陈列督导常态化运作
- 内容运营支持：本地内容与团购投放由区域内容运营承接
- 系统与数据：智慧零售 3.0 建制化管理 + 四流合一，门店与区域双视角复盘

# 六大运营模块
品牌 · 渠道 · 门店 · 供应链 · 流量 · 系统

# 单店复制路径（4 阶段）
1. 样板店：桐庐、沧州等样板门店跑通；标准＝单店模型稳定、月净利为正；方式＝直营或店中店两种形态并行验证
2. 区域公司：设立区域公司并配 3 人编制；标准＝门店拓展与督导流程可运转；方式＝按主推节点分批开店
3. 省内加密：浙江省内重点县市加密布点；标准＝同区域门店之间互相导流；方式＝依托区域公众号与本地生活投放
4. 跨省复制：向其他省份的渠道体系输出；标准＝跨区域督导与培训链路成熟；方式＝区域公司模式整体输出
"""

RE_CODE = re.compile(r"^代码块\s*\n?\s*Plain\s*Text\s*\n", re.I)
RE_PHONE = re.compile(r"(?<!\d)(1[3-9]\d{9})(?!\d)")
RE_LANDLINE = re.compile(r"(?<!\d)(0\d{2,3}[\-\s]?\d{7,8})(?!\d)")
RE_ID = re.compile(r"(?<!\d)(\d{17}[\dXx])(?!\d)")


def clean(t):
    t = t.replace("\u200c", "").replace("‌", "")
    t = re.sub(r"[ \t]+\n", "\n", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def build_manual(src):
    idx_path = os.path.join(src, "index.json")
    blocks_path = os.path.join(src, "blocks_v3.json")
    for p in (idx_path, blocks_path, TREE):
        if not os.path.exists(p):
            sys.exit("✗ 缺少源数据: %s\n  手册源目录可通过 --src 指定" % p)

    blocks = json.load(open(blocks_path, encoding="utf-8"))
    tree = json.load(open(TREE, encoding="utf-8"))

    flat = []

    def walk(ns, depth=0):
        for n in ns:
            flat.append((n["t"], depth))
            walk(n["children"], depth + 1)

    walk(tree)

    parts = []
    for title, _depth in flat:
        chunks, seen = [], set()
        for b in blocks.get(title) or []:
            if b.get("t") == "table":
                rows = [r for r in (b.get("rows") or []) if any(c for c in r)]
                if not rows:
                    continue
                w = max(len(r) for r in rows)
                rows = [r + [""] * (w - len(r)) for r in rows]
                chunks.append("[表格]\n" + "\n".join(" | ".join(r) for r in rows))
                continue
            if b.get("t") == "img":
                continue
            v = b.get("v", "")
            if not v or v in seen:
                continue
            seen.add(v)
            v = clean(v)
            if not v:
                continue
            if RE_CODE.match(v):
                v = RE_CODE.sub("", v).strip()
                chunks.append("[操作路径]\n" + v)
            else:
                chunks.append(v)
        if chunks:
            parts.append("# " + title + "\n" + "\n\n".join(chunks))
    return "\n\n".join(parts), len(flat)


def verify(franchise, manual, chapters):
    """知识库完整性校验 —— 防止把含敏感信息或结构损坏的版本推上线"""
    problems = []
    text = franchise + "\n" + manual

    for label, pat in (("手机号", RE_PHONE), ("固话", RE_LANDLINE), ("身份证", RE_ID)):
        hits = set(pat.findall(text))
        if hits:
            problems.append("含 %d 个%s（示例 %s）" % (len(hits), label, list(hits)[:3]))

    if manual.count("\n# ") < chapters - 2:
        problems.append("章节数异常（%d 标题 vs 期望 %d）" % (manual.count("\n# ") + 1, chapters))

    if len(manual) < 50000:
        problems.append("手册正文过短（%d 字），可能源数据缺失" % len(manual))

    if "[表格]" not in manual:
        problems.append("手册内无表格，源数据可能异常")

    return problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.environ.get("MANUAL_SRC", DEFAULT_SRC))
    ap.add_argument("--check", action="store_true", help="只校验现有知识库，不重新生成")
    args = ap.parse_args()

    if args.check:
        if not os.path.exists(OUT):
            sys.exit("✗ 知识库不存在: %s" % OUT)
        kb = json.load(open(OUT, encoding="utf-8"))
        chapters = kb.get("manual", "").count("\n# ") + 1
        print("校验现有知识库: %s" % OUT)
    else:
        manual, chapters = build_manual(args.src)
        problems = verify(FRANCHISE, manual, chapters)
        if problems:
            print("✗ 校验未通过，已中止写入：")
            for p in problems:
                print("   -", p)
            sys.exit(1)
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        json.dump(
            {"franchise": FRANCHISE.strip(), "manual": manual},
            open(OUT, "w", encoding="utf-8"),
            ensure_ascii=False,
            indent=1,
        )
        print("已生成 %s" % OUT)

    kb = json.load(open(OUT, encoding="utf-8"))
    problems = verify(kb.get("franchise", ""), kb.get("manual", ""), chapters)
    if problems:
        print("✗ 校验未通过：")
        for p in problems:
            print("   -", p)
        sys.exit(1)

    print("  招商知识  %6d 字" % len(kb.get("franchise", "")))
    print("  手册正文  %6d 字（%d 章）" % (len(kb.get("manual", "")), chapters))
    print("  文件大小  %6d 字节" % os.path.getsize(OUT))
    print("  敏感信息   0（手机号/固话/身份证均无）")
    print("✓ 知识库校验通过")


if __name__ == "__main__":
    main()
