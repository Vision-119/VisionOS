import type { Metadata } from "next";
import Planned from "../_components/Planned";

export const metadata: Metadata = { title: "전사 현황 | Vision119 OS" };

// /overview — 전사 현황. In the sidebar for 관리자 only (others see 일정 there).
export default function OverviewPage() {
  return (
    <Planned
      crumb="공통 · 전사 현황"
      title="전사 현황"
      description="회사 전체 사업이 어느 단계에 있는지, 어디서 늦어지는지 한 화면에서 봅니다."
      features={["단계(창고)별 건수·지연", "부서별 진행 중인 일", "매출 요약", "주간 요약"]}
    />
  );
}
