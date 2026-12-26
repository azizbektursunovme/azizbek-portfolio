import { resolveLocale } from "@/i18n/dictionaries";
import JourneySection from "@/components/journey/JourneySection";
import Still from "@/components/Still";
import { profile } from "@/data/profile";
import { SITE_URL } from "@/lib/site";
import { tr } from "@/lib/localize";

interface PageProps {
  params: Promise<{ lang: string }>;
}

export default async function HomePage(props: PageProps) {
  const { lang } = await props.params;
  const locale = resolveLocale(lang);

  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    jobTitle: tr(profile.jobTitle, locale),
    worksFor: { "@type": "Organization", name: "GFS Group LLC" },
    url: `${SITE_URL}/${locale}`,
    sameAs: [profile.instagram, profile.telegram, profile.linkedin].filter(Boolean),
    knowsLanguage: profile.languages.map((l) => l.name),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replaceAll("<", String.fromCharCode(92) + "u003c") }}
      />
      <JourneySection locale={locale} />
      {/* The walk is the whole page. This one screen stands in for it where 3D cannot run (app/globals.css). */}
      <div data-light>
        <Still locale={locale} />
      </div>
    </>
  );
}
