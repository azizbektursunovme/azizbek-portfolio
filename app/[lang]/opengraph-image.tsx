import { ogCard, ogSize, ogContentType } from "@/lib/og";
import { resolveLocale } from "@/i18n/dictionaries";
import { profile } from "@/data/profile";
import { tr } from "@/lib/localize";

/*
 * One card per locale. generateImageMetadata (rather than a static `alt`
 * export) so the og:image:alt text is in the page's language; it serves the
 * card at /{lang}/opengraph-image/card.
 */
export function generateImageMetadata({ params }: { params: { lang: string } }) {
  const locale = resolveLocale(params.lang);
  return [
    {
      id: "card",
      alt: `${profile.name} — ${tr(profile.jobTitle, locale)}`,
      size: ogSize,
      contentType: ogContentType,
    },
  ];
}

export default function Image() {
  return ogCard("home");
}
