import { JsonLd } from "@/components/seo/json-ld";
import { person, webSite } from "@/components/seo/structured-data";
import { AuthLayout } from "@/features/auth/components/auth-layout";

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <AuthLayout>
      {children}
      <JsonLd things={[webSite(), person()]} />
    </AuthLayout>
  );
};

export default Layout;
