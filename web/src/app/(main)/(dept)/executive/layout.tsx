import { DeptShell } from "../_components/DeptShell";

// /executive — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["executive"]).
export default function ExecutiveLayout({ children }: LayoutProps<"/executive">) {
  return <DeptShell deptId="executive">{children}</DeptShell>;
}