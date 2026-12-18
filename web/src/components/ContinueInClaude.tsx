// 「Claude에서 이어가기」 — 화면의 내용을 담아 claude.ai 새 채팅을 엽니다 (claude.ai/new?q=…).
// 링크일 뿐이라 아무것도 자동으로 보내지 않습니다: 새 탭의 입력창에 글이 채워지고, 사람이 확인한 뒤 보냅니다.
// 개인정보(연락처·계좌 등)나 계약 금액이 들어간 화면에는 쓰지 않습니다.

/** 짧은 회사 소개 — 공식 표기 기준(주식회사 비전정보통신)에 맞춤. */
export const COMPANY_CONTEXT =
  "(주)비전정보통신(경기 평택)은 스마트폴, 고효율 융복합 보안등, 지능형 CCTV, LED 안내판 등을 만들고 전기·정보통신공사를 하며, 주 고객은 지자체·공공기관입니다.";

// 주소가 너무 길면 브라우저·서버가 자를 수 있어 본문을 줄입니다.
const MAX_CHARS = 1800;

export function claudeChatUrl(prompt: string) {
  const text = prompt.length > MAX_CHARS ? `${prompt.slice(0, MAX_CHARS)}\n…(이하 생략)` : prompt;
  return `https://claude.ai/new?q=${encodeURIComponent(text)}`;
}

/** compact: small full-width version for board cards. */
export function ContinueInClaude({ prompt, label = "Claude에서 이어가기", compact = false }: { prompt: string; label?: string; compact?: boolean }) {
  return (
    <a
      href={claudeChatUrl(prompt)}
      target="_blank"
      rel="noopener noreferrer"
      title="이 내용을 담아 claude.ai 새 채팅을 엽니다. 보내기 전에 내용을 확인하세요."
      className={`inline-flex items-center gap-1 rounded-lg border border-line-strong font-semibold text-ink transition-colors hover:bg-sunk ${compact ? "h-7 w-full justify-center px-2 text-[11px]" : "h-8 px-3 text-xs"}`}
    >
      <span aria-hidden className="text-[#d97757]">✦</span>
      {label}
      <span aria-hidden>↗</span>
      <span className="sr-only">(새 탭)</span>
    </a>
  );
}
