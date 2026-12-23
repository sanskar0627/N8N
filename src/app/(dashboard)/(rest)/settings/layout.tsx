import { EntityContainer, EntityHeader } from "@/components/entity-components";
import { SettingsNav } from "@/features/settings/components/settings-nav";

const Layout = ({ children }: { children: React.ReactNode }) => (
  <EntityContainer
    header={
      <EntityHeader
        title="Settings"
        description="Your account, plan and preferences"
      />
    }
  >
    <div className="flex flex-col gap-4 lg:flex-row lg:gap-8">
      <SettingsNav />
      <div className="min-w-0 flex-1 space-y-5 pb-6 lg:max-w-2xl">
        {children}
      </div>
    </div>
  </EntityContainer>
);

export default Layout;
