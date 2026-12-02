import { DeptShell } from "../../_components/DeptShell";

// /sales/pr — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["pr"]).
export default function PrLayout({ children }: LayoutProps<"/sales/pr">) {
  return <DeptShell deptId="pr">{children}</DeptShell>;
}