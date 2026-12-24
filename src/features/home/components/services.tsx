import { CheckIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  CREDENTIAL_CONFIG,
  type SupportedCredentialType,
} from "@/features/credentials/config";
import { CREDENTIAL_SERVICE_GROUPS } from "@/features/credentials/services";
import { cn } from "@/lib/utils";
import { Section } from "./section";

const SERVICES = CREDENTIAL_SERVICE_GROUPS.flatMap(({ services }) => services);

export const Services = ({
  connectedTypes,
}: {
  connectedTypes: readonly string[];
}) => {
  const isConnected = (type: SupportedCredentialType) =>
    connectedTypes.includes(type);
  const count = SERVICES.filter(({ type }) => isConnected(type)).length;

  return (
    <Section
      title={count === 0 ? "Connect your apps" : "Your apps"}
      link={{ href: "/credentials", label: "Manage" }}
    >
      <ul className="grid grid-cols-5 gap-x-1 gap-y-2 sm:gap-2 lg:grid-cols-8 xl:grid-cols-[repeat(15,minmax(0,1fr))]">
        {SERVICES.map(({ type, name, benefit }) => (
          <li key={type}>
            <Link
              href={`/credentials?search=${encodeURIComponent(name)}`}
              title={benefit}
              className="flex flex-col items-center gap-2 rounded-lg py-2 text-center outline-none transition-colors duration-150 hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="relative flex size-13 items-center justify-center rounded-2xl bg-background shadow-[inset_0_0_0_1px_rgb(15_23_42/0.08),0_1px_2px_rgb(15_23_42/0.06)]">
                <Image
                  src={CREDENTIAL_CONFIG[type].icon}
                  alt=""
                  width={28}
                  height={28}
                  className="size-7 object-contain"
                />
                {isConnected(type) && (
                  <span className="absolute -right-1 -bottom-1 flex size-4.5 items-center justify-center rounded-full border-2 border-canvas bg-emerald-600 text-white">
                    <CheckIcon aria-hidden className="size-2.5 stroke-4" />
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "w-full truncate text-[11px]",
                  isConnected(type) ? "font-medium" : "text-muted-foreground",
                )}
              >
                {name.replace("Google ", "")}
                {isConnected(type) && (
                  <span className="sr-only"> (connected)</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
};
