import { DeptShell } from "../_components/DeptShell";

// /rnd — access check for every page in this department. Menu items live in lib/menu.ts (DEPT_SCREENS["rnd"]).
export default function RndLayout({ children }: LayoutProps<"/rnd">) {
  return <DeptShell deptId="rnd">{children}</DeptShell>;
}