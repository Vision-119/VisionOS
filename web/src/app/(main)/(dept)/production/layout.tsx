import { DeptShell } from "../_components/DeptShell";

// /production — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["production"]).
export default function ProductionLayout({ children }: LayoutProps<"/production">) {
  return <DeptShell deptId="production">{children}</DeptShell>;
}