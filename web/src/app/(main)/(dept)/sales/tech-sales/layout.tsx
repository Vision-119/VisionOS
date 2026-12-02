import { DeptShell } from "../../_components/DeptShell";

// /sales/tech-sales — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["tech-sales"]).
export default function TechSalesLayout({ children }: LayoutProps<"/sales/tech-sales">) {
  return <DeptShell deptId="tech-sales">{children}</DeptShell>;
}