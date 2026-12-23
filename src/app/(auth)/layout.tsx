import {
  SoftwareApplicationJsonLd,
  WebSiteJsonLd,
} from "@/components/seo/json-ld";
import { AuthLayout } from "@/features/auth/components/auth-layout";

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <AuthLayout>
      {children}
      <SoftwareApplicationJsonLd />
      <WebSiteJsonLd />
    </AuthLayout>
  );
};

export default Layout;
