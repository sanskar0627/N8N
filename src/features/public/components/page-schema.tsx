import { JsonLd } from "@/components/seo/json-ld";
import {
  breadcrumbList,
  person,
  type Thing,
  webPage,
  webSite,
} from "@/components/seo/structured-data";
import { getUpdatedAt } from "@/components/seo/updated-at";
import { CONTENT_UPDATED_AT } from "../pages";
import { type Crumb, HOME_CRUMB } from "./page-parts";

export const PageSchema = ({
  page,
  crumbs,
  type,
  more = [],
}: {
  page: { title: string; description: string; path: string };
  crumbs?: Crumb[];
  type?: Parameters<typeof webPage>[0]["type"];
  more?: Thing[];
}) => (
  <JsonLd
    things={[
      webPage({
        ...page,
        type,
        updatedAt: getUpdatedAt(page.path) ?? CONTENT_UPDATED_AT,
      }),
      ...(crumbs
        ? [
            breadcrumbList(
              [HOME_CRUMB, ...crumbs].map(({ label, href }) => ({
                name: label,
                path: href,
              })),
            ),
          ]
        : []),
      ...more,
      webSite(),
      person(),
    ]}
  />
);
