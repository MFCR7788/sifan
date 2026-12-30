import AiReviewBoard from '@/components/console/AiReviewBoard';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * M12 · AI 员工审核台（服务端守卫）
 *
 * AI 员工每天自动产出内容（选题 → 写稿 → GEO 巡检 → 平台适配 → 排期），
 * 全部停在待审队列。BOSS 在这里点「通过并落库」，平台条目直接进入 M4 发布闸门的待审队列。
 *
 * AI 不发布 —— 抖音 / 小红书 / 视频号等平台需要人工登录后台，
 * 这一段本来就不可能自动化，留给人的闸门反而是安全边界。
 */
export default async function AiReviewPage() {
  await requireConsolePage('ops', '/console', '/review');
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-base font-semibold text-gray-900">AI 员工 · 审核台</h3>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-gray-600">
          AI 员工每天从真实数据里选题（AI 引擎问过但没引用我们的问法、官网内容薄弱的产品页），
          按 GEO 8 项标准写稿并适配到各平台。产出停在这里等你审 ——
          通过就落库并进入发布闸门待审队列，驳回会记下你的意见，下次它就知道该往哪个方向改。
        </p>
      </div>
      <AiReviewBoard />
    </div>
  );
}
