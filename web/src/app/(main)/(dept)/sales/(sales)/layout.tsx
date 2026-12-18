// /sales — 현황판은 로그인한 모두가 읽는다 (결정 6: 나머지는 읽기만). 쓰기는 canWriteSales 로 각 화면·액션이 막는다.
// 그래서 DeptShell(부서 구성원 제한)을 쓰지 않는다. 로그인은 (main) 레이아웃과 각 페이지의 requireUser 가 확인한다.
// 메뉴(사이드바·상단 탭)는 lib/menu.ts (DEPT_SCREENS["sales"]).
export default function SalesLayout({ children }: LayoutProps<"/sales">) {
  return <>{children}</>;
}
