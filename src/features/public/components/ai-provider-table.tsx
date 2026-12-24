import { AI_PROVIDER_IDS, AI_PROVIDERS } from "@/features/ai/providers";
import { getSecretHelp } from "@/features/credentials/components/secret-help";
import { ComparisonTable } from "./page-parts";
import { OutsideLink } from "./public-link";

export const AiProviderTable = () => (
  <ComparisonTable
    label="AI providers in M9M"
    columns={[
      "Provider",
      "First model",
      "Other models to start with",
      "Where to get a key",
    ]}
    rows={AI_PROVIDER_IDS.map((id) => {
      const { name, suggestedModels, defaultModel } = AI_PROVIDERS[id];
      const first = suggestedModels.find((model) => model.id === defaultModel);
      const others = suggestedModels.filter((model) => model !== first);
      const { url, linkLabel } = getSecretHelp(id);
      return {
        name,
        cells: [
          first?.name ?? defaultModel,
          others.map((model) => model.name).join(", "),
          <OutsideLink key={id} href={url}>
            {linkLabel}
          </OutsideLink>,
        ],
      };
    })}
  />
);
