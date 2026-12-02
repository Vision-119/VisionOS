import { DeptShell } from "../../_components/DeptShell";

// /sales/sales-planning — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["sales-planning"]).
export default function SalesPlanningLayout({ children }: LayoutProps<"/sales/sales-planning">) {
  return <DeptShell deptId="sales-planning">{children}</DeptShell>;
}