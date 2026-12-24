import { serializeJsonLd, type Thing } from "./structured-data";

export const JsonLd = ({ things }: { things: Thing[] }) => {
  const content = {
    dangerouslySetInnerHTML: { __html: serializeJsonLd(things) },
  };

  return <script type="application/ld+json" {...content} />;
};
