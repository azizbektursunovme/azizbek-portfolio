import { ogCard, ogSize, ogContentType } from "@/lib/og";
import { resolveLocale } from "@/i18n/dictionaries";
import { getProject } from "@/data/projects";
import { profile } from "@/data/profile";
import { caseCopy } from "@/data/sections";
import { projectTitle, tr } from "@/lib/localize";

type Params = { lang: string; slug: string };

/* Per-locale alt text (see app/[lang]/opengraph-image.tsx); served at /{lang}/work/{slug}/opengraph-image/card. */
export function generateImageMetadata({ params }: { params: Params }) {
  const locale = resolveLocale(params.lang);
  const project = getProject(params.slug);
  const label = tr(caseCopy.caseStudy, locale);
  return [
    {
      id: "card",
      alt: project ? `${label}: ${projectTitle(project, locale)} — ${profile.name}` : label,
      size: ogSize,
      contentType: ogContentType,
    },
  ];
}

export default async function Image(props: { params: Params | Promise<Params> }) {
  const { slug } = await props.params;
  return ogCard(getProject(slug) ? slug : "home");
}
