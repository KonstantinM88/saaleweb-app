import { IndustryGuideLinks } from "@/widgets/industries-page/IndustryGuide";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Boxes, ChevronDown, ClipboardList, Database, Factory, Layers3, Search, Workflow } from "lucide-react";
import { getPathname, Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { LocaleSlugsProvider } from "@/features/language-switcher/LocaleSlugsContext";
import { getContactHref } from "@/shared/lib/contactHref";
import { getHomeHref } from "@/shared/lib/localizedPath";
import { JsonLd } from "@/shared/seo/JsonLd";
import { breadcrumbSchema, serviceSchema, webPageSchema } from "@/shared/seo/schema";
import { Breadcrumbs, type Crumb } from "@/shared/ui/Breadcrumbs";
import { BrandText } from "@/shared/ui/BrandText";
import { Container } from "@/shared/ui/Container";
import { Navbar } from "@/widgets/navbar/Navbar";
import { Footer } from "@/widgets/footer/Footer";
import { getSeoServiceSlugMap, type Phase4SlugMap } from "@/widgets/seo-landing/phase4Content";
import { B2BShowcase } from "./B2BShowcase";
import { BuyerBriefDemo } from "./BuyerBriefDemo";
import type { B2BContent } from "./content/b2b";

const headingClass = "max-w-3xl text-[clamp(1.75rem,4vw,2.875rem)] font-bold leading-[1.13] tracking-tight text-dark";
const primaryClass = "btn-shine inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-center text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500";
const secondaryClass = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 py-3 text-center text-sm font-bold text-dark transition hover:border-violet-500 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500";
const capabilityIcons = [Boxes, ClipboardList, Workflow, Factory, Layers3, Search];

type Props = {
  content: B2BContent;
  locale: AppLocale;
  path: string;
  parent: { name: string; href: Crumb["href"]; path: string };
  homeLabel: string;
  localeSlugs: Phase4SlugMap;
};

export function B2BLandingPage({ content, locale, path, parent, homeLabel, localeSlugs }: Props) {
  const contactHref = getContactHref(locale);
  const auditHref = getPathname({ locale, href: "/audit" });
  const title = `${content.heading} ${content.accent}`;
  const service = { name: content.eyebrow, description: content.metaDescription, path, locale };
  const relatedServices = [
    { slug: "website-relaunch", label: content.links.relaunch },
    { slug: "automatisierung", label: content.links.automation },
    { slug: "api-integrationen", label: content.links.integrations },
    { slug: "ki-optimierung", label: content.links.ai },
  ];

  return (
    <LocaleSlugsProvider slugs={localeSlugs}>
      <Navbar />
      <JsonLd data={[
        { ...serviceSchema(service), areaServed: { "@type": "Country", name: "Germany" } },
        webPageSchema({ ...service, name: title }),
        breadcrumbSchema([
          { name: homeLabel, path: getHomeHref(locale) },
          { name: parent.name, path: parent.path },
          { name: content.navLabel, path },
        ]),
      ]} />
      <main>
        <div className="relative isolate bg-[linear-gradient(180deg,#f8f6ff_0%,#fff_100%)]">
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_84%_12%,#e9ddff_0%,transparent_54%),radial-gradient(ellipse_at_0%_84%,#fce9f5_0%,transparent_45%)]" />
          <Breadcrumbs items={[{ name: homeLabel, href: "/" }, { name: parent.name, href: parent.href }, { name: content.navLabel }]} />
          <section aria-labelledby="b2b-title" className="pb-12 pt-6 sm:pb-20 sm:pt-10 lg:pb-24">
            <Container>
              <div className="grid items-center gap-9 lg:grid-cols-[1.13fr_0.87fr] lg:gap-12">
                <div className="min-w-0">
                  <p className="eyebrow">{content.eyebrow}</p>
                  <h1 id="b2b-title" className="mt-4 text-[clamp(1.9rem,5.1vw,3.65rem)] font-extrabold leading-[1.06] tracking-tight [overflow-wrap:anywhere] text-dark">
                    {content.heading}{" "}<span className="block text-violet-700">{content.accent}</span>
                  </h1>
                  <p className="mt-5 max-w-xl text-[clamp(1rem,1.55vw,1.14rem)] leading-relaxed text-muted">{content.lead}</p>
                  <div className="mt-7 flex flex-wrap gap-3">
                    <a href={contactHref} className={primaryClass}>{content.contact}<ArrowRight size={17} className="shrink-0" aria-hidden /></a>
                    <a href={auditHref} className={secondaryClass}>{content.audit}</a>
                  </div>
                  <p className="mt-5 text-sm font-semibold text-slate-600">{content.region}</p>
                </div>

                <B2BShowcase showcase={content.showcase} />
              </div>
            </Container>
          </section>
        </div>

        <section aria-labelledby="b2b-answer" className="pb-14 md:pb-20">
          <Container>
            <div className="rounded-2xl border border-violet-100 bg-violet-50/65 p-5 sm:p-8 lg:grid lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
              <h2 id="b2b-answer" className="text-xl font-bold tracking-tight text-dark sm:text-2xl"><BrandText text={content.answer.title} /></h2>
              <p className="mt-3 leading-relaxed text-ink lg:mt-0"><BrandText text={content.answer.text} /></p>
            </div>
          </Container>
        </section>

        <section id="industry-demo" aria-labelledby="b2b-sectors" className="scroll-mt-24 pb-14 md:pb-20">
          <Container>
            <h2 id="b2b-sectors" className={headingClass}>{content.sectorsTitle}</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted">{content.sectorsIntro}</p>
            <BuyerBriefDemo labels={content.demo} sectors={content.sectors.map(({ title, brief }) => ({ title, brief }))} contactHref={contactHref} />
            <h3 className="mt-8 text-xl font-bold tracking-tight text-dark">{content.demo.allExamples}</h3>
            <div className="mt-4 grid items-start gap-x-7 gap-y-2 lg:grid-cols-2">
              {content.sectors.map((sector) => (
                <details key={sector.title} className="group min-w-0 rounded-xl border border-line bg-white open:border-violet-200 open:bg-violet-50/50">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold text-dark hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-violet-600 [&::-webkit-details-marker]:hidden">
                    {sector.title}<ChevronDown size={17} className="shrink-0 text-violet-700 group-open:rotate-180 motion-safe:transition-transform" aria-hidden />
                  </summary>
                  <div className="px-4 pb-5">
                    <p className="flex items-start gap-2 text-sm font-semibold text-violet-900"><Search size={16} className="mt-0.5 shrink-0" aria-hidden />{sector.query}</p>
                    <p className="mt-2 text-sm leading-relaxed text-ink">{sector.text}</p>
                  </div>
                </details>
              ))}
            </div>
          </Container>
        </section>

        <section aria-labelledby="b2b-capabilities" className="bg-surface py-14 md:py-20">
          <Container>
            <h2 id="b2b-capabilities" className={headingClass}>{content.capabilitiesTitle}</h2>
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {content.capabilities.map((item, index) => {
                const Icon = capabilityIcons[index];
                return (
                  <article key={item.title} className="rounded-2xl border border-line bg-white p-5 sm:p-6">
                    <Icon size={23} className="mb-4 text-violet-700" aria-hidden />
                    <h3 className="text-lg font-bold text-dark">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{item.text}</p>
                  </article>
                );
              })}
            </div>
          </Container>
        </section>

        <section aria-labelledby="b2b-search" className="bg-slate-950 py-14 text-white md:py-20">
          <Container>
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
              <div>
                <p className="text-sm font-bold tracking-wide text-violet-200">SEO · GEO · AIO</p>
                <h2 id="b2b-search" className="mt-3 max-w-2xl text-[clamp(1.75rem,4vw,2.875rem)] font-bold leading-tight tracking-tight">{content.search.title}</h2>
                <p className="mt-4 max-w-lg leading-relaxed text-slate-300">{content.search.text}</p>
                <p className="mt-5 max-w-lg border-l-2 border-violet-400 pl-4 text-sm leading-relaxed text-slate-300">{content.search.note}</p>
              </div>
              <div className="grid gap-3">
                {content.search.practices.map((practice) => (
                  <div key={practice.title} className="rounded-2xl border border-white/15 bg-white/5 p-5">
                    <h3 className="font-bold">{practice.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{practice.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </Container>
        </section>

        <section aria-labelledby="b2b-project" className="bg-surface py-14 md:py-20">
          <Container>
            <div className="grid items-center gap-8 overflow-hidden rounded-[24px] border border-line bg-white p-5 sm:p-7 lg:grid-cols-2 lg:p-9">
              <Image src="/images/cases/onebbau-monitor-phone-v1.webp" alt={content.project.alt} width={1536} height={1024} sizes="(min-width: 1024px) 525px, calc(100vw - 90px)" className="h-auto w-full rounded-xl" />
              <div>
                <p className="eyebrow">{content.project.label}</p>
                <h2 id="b2b-project" className="mt-3 text-[clamp(1.5rem,3vw,2.25rem)] font-bold tracking-tight text-dark">{content.project.title}</h2>
                <p className="mt-3 leading-relaxed text-muted">{content.project.text}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href={{ pathname: "/projekte/[slug]", params: { slug: "onebbau" } }} className={primaryClass}>{content.project.details}<ArrowRight size={16} aria-hidden /></Link>
                  <a href="https://www.onebbau.de/" className={secondaryClass}>{content.project.live}<ArrowUpRight size={16} aria-hidden /></a>
                </div>
              </div>
            </div>
          </Container>
        </section>

        <section aria-labelledby="b2b-process" className="py-14 md:py-20">
          <Container>
            <h2 id="b2b-process" className={headingClass}>{content.processTitle}</h2>
            <div className="mt-7 grid items-center gap-8 lg:grid-cols-2">
              <figure className="min-w-0 rounded-[26px] border border-violet-300/25 bg-[radial-gradient(ellipse_at_85%_0%,#342853_0%,#17182d_50%,#101423_100%)] p-4 text-white shadow-[0_26px_64px_-32px_#493283] sm:p-6">
                <figcaption className="flex items-center gap-3 text-xs font-semibold tracking-wide text-violet-200">
                  <Workflow size={19} className="shrink-0" aria-hidden />{content.example.label}
                </figcaption>
                <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-4 sm:p-5">
                  <p className="flex items-start gap-3 text-base font-bold sm:text-xl"><ClipboardList size={20} className="mt-0.5 shrink-0 text-violet-200" aria-hidden /> {content.example.title}</p>
                  <dl className="mt-4 grid grid-cols-2 gap-2 sm:gap-3">
                    {content.example.fields.map((field) => (
                      <div key={field.label} className="min-w-0 rounded-xl border border-white/10 bg-slate-950/40 p-2.5 sm:p-3">
                        <dt className="text-xs text-violet-200">{field.label}</dt>
                        <dd className="mt-1 text-[13px] leading-snug text-white sm:text-sm">{field.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <ol className="mt-4 grid gap-2 sm:grid-cols-3">
                  {content.example.stages.map((stage, index) => {
                    const Icon = [Search, ClipboardList, Database][index];
                    return <li key={stage} className="flex min-w-0 items-center gap-2 rounded-lg border border-white/10 p-2.5 text-xs text-violet-100"><Icon size={16} className="shrink-0" aria-hidden />{stage}</li>;
                  })}
                </ol>
              </figure>
              <ol className="grid list-decimal gap-6 pl-6 marker:font-bold marker:text-violet-700 md:gap-7">
                {content.process.map((step) => (
                  <li key={step.title} className="border-t border-line pt-4 pl-2">
                    <h3 className="text-lg font-bold text-dark">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
                  </li>
                ))}
              </ol>
            </div>
          </Container>
        </section>

        <section aria-labelledby="b2b-faq" className="bg-surface py-14 md:py-20">
          <Container>
            <h2 id="b2b-faq" className={headingClass}>{content.faqTitle}</h2>
            <div className="mt-7 grid max-w-4xl gap-3">
              {content.faq.map(({ q, a }) => (
                <details key={q} className="group rounded-xl border border-line bg-white">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-4 font-semibold text-dark focus-visible:outline-2 focus-visible:outline-violet-500 [&::-webkit-details-marker]:hidden">
                    {q}<ChevronDown size={18} className="shrink-0 text-violet-700 group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{a}</p>
                </details>
              ))}
            </div>
            <nav aria-label={content.linksTitle} className="mt-9">
              <h3 className="font-bold text-dark">{content.linksTitle}</h3>
              <ul className="mt-3 flex flex-wrap gap-2.5">
                {relatedServices.map(({ slug, label }) => {
                  const localizedSlug = getSeoServiceSlugMap(slug)?.[locale] ?? slug;
                  const href = getPathname({ locale, href: { pathname: "/leistungen/[slug]", params: { slug: localizedSlug } } });
                  return <li key={slug}><a href={href} className="inline-flex min-h-10 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-violet-800 hover:underline">{label}</a></li>;
                })}
                <li><Link href="/preise" className="inline-flex min-h-10 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-violet-800 hover:underline">{content.links.pricing}</Link></li>
              </ul>
            </nav>
          </Container>
        </section>

        <section aria-labelledby="b2b-contact" className="py-12 md:py-16">
          <Container>
            <div className="rounded-[26px] bg-[linear-gradient(125deg,#17172c,#30244c)] p-6 text-white sm:p-10">
              <h2 id="b2b-contact" className="max-w-3xl text-[clamp(1.65rem,4vw,2.75rem)] font-bold leading-tight tracking-tight">{content.close.title}</h2>
              <p className="mt-3 max-w-2xl leading-relaxed text-slate-200">{content.close.text}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href={contactHref} className={primaryClass}>{content.contact}<ArrowRight size={17} className="shrink-0" aria-hidden /></a>
                <a href={auditHref} className={secondaryClass}>{content.audit}</a>
              </div>
            </div>
          </Container>
        </section>
        <IndustryGuideLinks locale={locale} current="b2b" />
      </main>
      <Footer />
    </LocaleSlugsProvider>
  );
}
