import Link from 'next/link';
import { ArrowUpRight, Sparkles } from 'lucide-react';
export function Burst() {
  return (
    <svg
      className="burst"
      aria-hidden="true"
      width="1em"
      height="1em"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
    >
      <path d="M16 1v30M1 16h30M5.4 5.4l21.2 21.2M5.4 26.6L26.6 5.4" />
    </svg>
  );
}
export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="MingleRoom 首頁">
      <span className="logo-mark">
        <span />
        <span />
      </span>
      Mingle<span>Room</span>
      <i>
        <Burst />
      </i>
    </Link>
  );
}
export function Nav() {
  return (
    <header className="nav">
      <Logo />
      <div className="nav-right">
        <a href="/#how-it-works" className="nav-link">
          怎麼玩？
          <ArrowUpRight size={15} />
        </a>
        <span className="nav-pill">
          <span className="status-dot" />
          讓陌生，變熟悉
        </span>
      </div>
    </header>
  );
}
export function LocalLabel({
  source,
  modelId,
  backend,
}: { backend?: string; source?: 'gemini' | 'fallback' | null; modelId?: string | null } = {}) {
  return (
    <div className="local-label">
      <Sparkles size={13} />
      <span>
        {backend === 'firebase'
          ? 'Firebase 連線'
          : backend === 'emulator'
            ? 'Firebase 模擬器'
            : backend
              ? '本機預覽'
              : 'MingleRoom'}{' '}
        ·{' '}
        {source === 'gemini'
          ? `Gemini 出題${modelId ? ` · ${modelId}` : ''}`
          : source === 'fallback'
            ? '備用題庫 · 非 AI 生成'
            : backend === 'firebase' || backend === 'emulator'
              ? '等待房主選題'
              : '情境破冰遊戲'}
      </span>
    </div>
  );
}
export function Avatar({
  name,
  index = 0,
  small = false,
}: {
  name: string;
  index?: number;
  small?: boolean;
}) {
  return (
    <span className={`avatar avatar-${index % 5} ${small ? 'avatar-small' : ''}`} aria-hidden="true">
      {[...name][0]}
    </span>
  );
}
