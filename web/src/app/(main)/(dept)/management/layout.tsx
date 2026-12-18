import { DeptShell } from "../_components/DeptShell";

// /management — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["management"]).
export default function ManagementLayout({ children }: LayoutProps<"/management">) {
  return <DeptShell deptId="management">{children}</DeptShell>;
}