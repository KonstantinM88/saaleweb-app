import Image from "next/image";
import { ArrowRight, ArrowUpRight, ClipboardList } from "lucide-react";
import type { AppLocale } from "@/i18n/routing";
import { b2bByLocale } from "@/widgets/industry-premium/content/b2b";
import { demoHref, demoKeys, guideCopy, guideHref, type DemoKey } from "./industryGuideContent";
import styles from "./IndustryGuide.module.css";

const photos = {
  restaurant: "/images/industries/restaurant-menu/rinderrueckensteak-grill.webp",
  hotel: "/images/industries/hotel-comfort-room.webp",
  beauty: "/images/cases/permanent-halle.webp",
  construction: "/images/cases/onebbau-monitor-phone-v1.webp",
};

export function IndustryGuide({ locale, compact = false }: { locale: AppLocale; compact?: boolean }) {
  const copy = guideCopy[locale];
  const b2b = b2bByLocale[locale];
  const id = compact ? "home-industry-guide" : "industry-guide";
  const prompt = compact ? copy.home : copy.title;
  const Heading = compact ? "h4" : "h2";
  return (
    <fieldset id={id} className={styles.guide} data-compact={compact || undefined}>
      <legend className="sr-only">{prompt}</legend>
      <p className={styles.question} aria-hidden>{prompt}</p>
      <div className={styles.choices}>
        {demoKeys.map((key, index) => (
          <label key={key}>
            <input className="sr-only" type="radio" name={id} value={key} defaultChecked={index === 0} aria-controls={`${id}-${key}`} />
            {copy.demos[key].name}
          </label>
        ))}
      </div>
      {demoKeys.map((key) => (
        <article className={styles.panel} id={`${id}-${key}`} data-example={key} key={key}>
          <div className={styles.stage}>
            {key === "b2b" ? (
              <div className={styles.paper}>
                <span><ClipboardList size={17} aria-hidden />{b2b.demo.preview}</span>
                <strong>{b2b.sectors[0].brief.tasks[0]}</strong>
                <p>{b2b.sectors[0].brief.team}</p>
              </div>
            ) : (
              <Image src={photos[key]} alt="" fill sizes={compact ? "90px" : "(min-width: 1024px) 495px, (min-width: 640px) 640px, 94vw"} loading={!compact && key === "restaurant" ? "eager" : "lazy"} className={styles.photo} />
            )}
          </div>
          <div className={styles.story}>
            <Heading>{copy.demos[key].title}</Heading>
            {!compact && <p>{copy.demos[key].text}</p>}
            <a href={demoHref(locale, key)}>{copy.demos[key].action}<ArrowRight size={17} aria-hidden /></a>
          </div>
        </article>
      ))}
      {compact && <a className={styles.browse} href={guideHref(locale)}>{copy.browse}<ArrowRight size={14} aria-hidden /></a>}
    </fieldset>
  );
}

const companion = { restaurant: "hotel", hotel: "restaurant", beauty: "hotel", construction: "b2b", b2b: "construction" } as const;

export function IndustryGuideLinks({ locale, current }: { locale: AppLocale; current: DemoKey }) {
  const copy = guideCopy[locale];
  const related = companion[current];
  return (
    <nav aria-label={copy.browse} className={styles.related}>
      <a href={guideHref(locale)}>{copy.browse}<ArrowRight size={16} aria-hidden /></a>
      <a href={demoHref(locale, related)}>{copy.demos[related].name} · {copy.demos[related].action}<ArrowUpRight size={15} aria-hidden /></a>
    </nav>
  );
}
