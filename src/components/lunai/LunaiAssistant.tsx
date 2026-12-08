'use client';

import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { SITE } from '@/lib/site';

/**
 * 官网 AI 助手（右下角悬浮）
 *
 * 能力：招商加盟问答 + 智慧零售 3.0 操作手册问答。
 * 模型：MiniMax M3（Anthropic 兼容流式），服务端注入整份手册 + 招商知识。
 *
 * 设计要点：
 *  - 路耐极简风：白底近黑字，香槟金点缀，与官网视觉统一
 *  - 移动端全屏、桌面端右下角浮层
 *  - 预置引导问题，降低首次使用门槛
 */

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

const QUICK_ASKS = [
  '加盟要多少钱？',
  '零加盟费是真的吗？',
  '单店回本周期多久？',
  '怎么设置门店分账？',
  '优惠券怎么创建？',
  '小程序商城怎么装修？',
];

/**
 * 机器人头像图标（天线 + 头 + 双眼 + 嘴 + 耳朵）
 * 收起态的悬浮球与展开态的标题栏共用，保证品牌形象一致。
 */
function RobotIcon({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {/* 天线 */}
      <path d="M12 3v2.5" />
      <circle cx="12" cy="2" r="1.3" fill="currentColor" stroke="none" />
      {/* 头 */}
      <rect x="4" y="5.5" width="16" height="12" rx="3.2" />
      {/* 眼 */}
      <circle cx="9" cy="11" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11" r="1.5" fill="currentColor" stroke="none" />
      {/* 嘴 */}
      <path d="M9.5 14.6h5" />
      {/* 耳朵 */}
      <path d="M2.5 10.5v2M21.5 10.5v2" />
    </svg>
  );
}

/**
 * 轻量 Markdown 渲染。
 * 模型输出常用 **加粗** 与换行；不引入 markdown 库（避免包体积与 XSS 面），
 * 只处理安全的行内加粗，其余内容一律按纯文本转义输出。
 */
function renderRich(text: string) {
  const lines = text.split('\n');
  return lines.map((line, li) => {
    // 拆出 **加粗** 片段
    const parts: React.ReactNode[] = [];
    let rest = line;
    let key = 0;
    const re = /\*\*([^*]+)\*\*/g;
    let m: RegExpExecArray | null;
    let last = 0;
    while ((m = re.exec(rest)) !== null) {
      if (m.index > last) parts.push(rest.slice(last, m.index));
      parts.push(
        <strong key={`b${li}-${key++}`} className="font-medium text-snow">
          {m[1]}
        </strong>
      );
      last = m.index + m[0].length;
    }
    if (last < rest.length) parts.push(rest.slice(last));
    return (
      <span key={li} className="block">
        {parts.length ? parts : ' '}
      </span>
    );
  });
}

export default function LunaiAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 120);
  }, [open]);

  // 切页时收起，避免遮挡
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const send = async (text: string) => {
    const q = (text ?? '').trim();
    if (!q || loading) return;

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, conversationHistory: history }),
      });

      if (!res.ok || !res.body) throw new Error('服务异常');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: 'assistant', content: buf };
          return next;
        });
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: '抱歉，服务暂时不可用，请稍后再试。也可以直接拨打加盟热线 ' + SITE.hotline + '。',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // ── 收起态：悬浮球 ─────────────────────────────────
  // 注意令牌语义：ink = 白（页面底色），snow = 近黑（主文字）
  // 所以黑底按钮用 bg-snow + text-ink（白字）
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="打开 AI 助手"
        className="group fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-full bg-snow py-2.5 pl-2.5 pr-5 text-ink shadow-2xl transition-transform hover:scale-105 md:bottom-8 md:right-8"
      >
        {/* 机器人头像：白底黑线，在黑色胶囊上形成反差 */}
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-snow">
          <RobotIcon size={24} />
          {/* 在线状态点 */}
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-gold ring-2 ring-snow" />
        </span>
        <span className="text-[0.8rem] font-medium tracking-wide">AI 助手</span>
      </button>
    );
  }

  // ── 展开态：对话面板 ───────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] md:inset-auto md:bottom-8 md:right-8 md:bg-transparent md:backdrop-blur-none">
      <div className="flex h-[82vh] w-full flex-col overflow-hidden rounded-t-2xl border border-ink-4 bg-ink shadow-2xl md:h-[640px] md:w-[420px] md:rounded-2xl">
        {/* 头部 */}
        <div className="flex items-start justify-between border-b border-ink-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink-2 text-snow">
              <RobotIcon size={26} />
              <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-gold ring-2 ring-ink" />
            </span>
            <div>
              <h3 className="text-[0.95rem] font-medium text-snow">路耐 AI 助手</h3>
              <p className="mt-0.5 text-xs text-mist">招商加盟 · 操作手册问答</p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="关闭 AI 助手"
            className="flex h-8 w-8 items-center justify-center rounded-full text-mist transition-colors hover:bg-ink-3 hover:text-snow"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* 消息区 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.length === 0 && (
            <div className="pt-2">
              <p className="text-sm leading-relaxed text-mist">
                您好，我是路耐 AI 助手。可以回答<strong className="font-medium text-snow">加盟合作</strong>与
                <strong className="font-medium text-snow">智慧零售 3.0 系统操作</strong>相关的问题。
              </p>
              <p className="mt-1.5 text-xs text-mist/75">试试这些问题：</p>
              <div className="mt-3 space-y-2">
                {QUICK_ASKS.map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="block w-full rounded-lg border border-ink-4 px-3 py-2 text-left text-[0.8rem] text-mist transition-colors hover:border-gold/60 hover:text-snow"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={
                  m.role === 'user'
                    ? 'max-w-[86%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-snow px-4 py-2.5 text-[0.82rem] leading-relaxed text-ink'
                    : 'max-w-[92%] break-words rounded-2xl rounded-bl-md bg-ink-2 px-4 py-2.5 text-[0.82rem] leading-relaxed text-snow'
                }
              >
                {m.role === 'assistant' ? (
                  renderRich(m.content)
                ) : (
                  m.content
                )}
                {m.role === 'assistant' && !m.content && (
                  <span className="inline-block h-3 w-1 animate-pulse bg-gold align-middle" />
                )}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {/* 输入区 */}
        <div className="border-t border-ink-4 px-4 py-3">
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              placeholder="问点加盟或系统操作的事…"
              className="max-h-28 min-h-[42px] flex-1 resize-none rounded-xl border border-ink-4 bg-ink-2 px-3.5 py-2.5 text-[0.82rem] text-snow outline-none transition-colors placeholder:text-mist/60 focus:border-gold/60"
            />
            <button
              onClick={() => send(input)}
              disabled={loading || !input.trim()}
              aria-label="发送"
              className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-gold text-on-gold transition-opacity disabled:opacity-35"
            >
              {loading ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-on-gold/30 border-t-on-gold" />
              ) : (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          </div>
          <p className="mt-2 text-[0.68rem] text-mist/60">
            AI 生成内容仅供参考，以官方口径为准 · 加盟热线 {SITE.hotline}
          </p>
        </div>
      </div>
    </div>
  );
}
