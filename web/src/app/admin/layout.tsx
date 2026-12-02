import AppShell from "../../components/shell/AppShell";

// 관리자 모드. Each admin page checks canManageOrg itself.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <AppShell mode="admin">{children}</AppShell>;
}
