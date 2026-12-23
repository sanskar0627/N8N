import { AppHeader } from "@/components/app-header";

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      <AppHeader />
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </>
  );
};

export default Layout;
