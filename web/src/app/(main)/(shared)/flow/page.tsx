import type { Metadata } from "next";
import Planned from "../_components/Planned";

export const metadata: Metadata = { title: "업무 흐름도 | Vision119 OS" };

export default function FlowPage() {
  return (
    <Planned
      crumb="공통 · 업무 흐름도"
      title="업무 흐름도"
      description="계약부터 대금 청구까지, 일이 어느 부서를 거쳐 어떤 서류로 넘어가는지 보여 줍니다."
      features={["계약 → 생산 → 출하 → 설치 → 검수 → 대금 청구", "단계별 담당 부서", "단계별 서류", "받는 요청 → 부서 안의 일 → 내보내는 결과"]}
    />
  );
}
