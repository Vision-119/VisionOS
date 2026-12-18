import type { Metadata } from "next";
import Planned from "../_components/Planned";

export const metadata: Metadata = { title: "일정 | Vision119 OS" };

export default function SchedulePage() {
  return (
    <Planned
      crumb="공통 · 일정"
      title="일정"
      description="내 일정과 팀 일정, 납기·출고 날짜, 연차·출장을 한 달력에서 봅니다."
      features={["내 일정", "팀 일정", "납기 · 출고", "연차 · 출장", "회의"]}
    />
  );
}
