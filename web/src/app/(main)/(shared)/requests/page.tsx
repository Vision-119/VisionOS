import type { Metadata } from "next";
import Planned from "../_components/Planned";

export const metadata: Metadata = { title: "요청함 | Vision119 OS" };

export default function RequestsPage() {
  return (
    <Planned
      crumb="공통 · 요청함"
      title="요청함"
      description="부서 사이의 요청을 보내고 받습니다. 요청 → 접수 → 진행 → 완료/지연 단계로 움직입니다."
      features={["받은 요청", "보낸 요청", "요청 → 접수 → 진행 → 완료/지연", "첨부파일", "지연 알림"]}
    />
  );
}
