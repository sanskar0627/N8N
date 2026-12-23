import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const Layout = async ({ children }: { children: React.ReactNode }) => {
  const sidebarState = (await cookies()).get("sidebar_state")?.value;

  return (
    <SidebarProvider defaultOpen={sidebarState !== "false"}>
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-background text-sm font-medium shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <AppSidebar />
      <SidebarInset
        id="content"
        tabIndex={-1}
        className="min-w-0 bg-canvas outline-none"
      >
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
};

export default Layout;
