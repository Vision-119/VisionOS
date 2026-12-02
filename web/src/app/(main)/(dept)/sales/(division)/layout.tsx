import { DeptShell } from "../../_components/DeptShell";

// /sales — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["sales"]).
export default function SalesLayout({ children }: LayoutProps<"/sales">) {
  return <DeptShell deptId="sales">{children}</DeptShell>;
}