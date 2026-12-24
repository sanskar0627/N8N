import type { Metadata } from "next";
import { getFirstName } from "@/features/account/lib/profile";
import { getTimeZone } from "@/features/account/server/time-zone";
import { requireSession } from "@/features/auth/server/session";
import { Home } from "@/features/home/components/home";
import { buildExampleBoard } from "@/features/home/lib/board";
import { EXAMPLE_IDS, pickIdeas } from "@/features/home/lib/ideas";
import { getHomeOverview } from "@/features/home/server/overview";
import {
  findWorkflowTemplate,
  getTemplateNeeds,
  getTemplateSummaries,
} from "@/features/workflows/templates";

export const metadata: Metadata = { title: "Home" };

const DAY_MS = 24 * 60 * 60_000;

const Page = async () => {
  const { user } = await requireSession("/home");
  const { saved, timeZone } = await getTimeZone(user.id);
  const overview = await getHomeOverview(user, timeZone);
  const templates = getTemplateSummaries();

  const examples = EXAMPLE_IDS.flatMap((id) => {
    const template = findWorkflowTemplate(id);
    return template
      ? [buildExampleBoard(template, getTemplateNeeds(template))]
      : [];
  });

  return (
    <Home
      overview={overview}
      firstName={getFirstName(user)}
      timeZone={timeZone}
      hasSavedTimeZone={saved !== null}
      examples={examples}
      ideas={pickIdeas(
        templates,
        (overview.boards.length > 0 ? overview.boards : examples).map(
          ({ name }) => name,
        ),
        Math.floor(overview.now / DAY_MS),
      )}
    />
  );
};

export default Page;
