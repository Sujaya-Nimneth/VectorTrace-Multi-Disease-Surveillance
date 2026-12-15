import { Outlet } from "@tanstack/react-router";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export default function Workspace() {
  return (
    <AppShell
      variant="wash"
      height="fill"
      contentPadding={0}
      topNav={<TopBar />}
      sideNav={<Sidebar />}
    >
      <Outlet />
    </AppShell>
  );
}
