import AppShell from "../../components/shell/AppShell";

// Every signed-in work page: (shared) = pages for everyone, (dept) = one department's pages.
export default function MainLayout({ children }: LayoutProps<"/">) {
  return <AppShell mode="work">{children}</AppShell>;
}
