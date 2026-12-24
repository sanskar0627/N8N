import type { ReactNode } from "react";
import { PublicShell } from "@/features/public/components/public-shell";

const Layout = ({ children }: { children: ReactNode }) => (
  <PublicShell>{children}</PublicShell>
);

export default Layout;
