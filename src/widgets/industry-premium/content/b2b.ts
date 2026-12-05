import { b2bDe } from "./b2b.de";
import { b2bEn } from "./b2b.en";
import { b2bRu } from "./b2b.ru";

export const b2bSlugs = { de: "b2b-website", en: "b2b-website", ru: "sayt-dlya-b2b" };
export const b2bByLocale = { de: b2bDe, en: b2bEn, ru: b2bRu };

export type BuyerBrief = {
  industry: "construction" | "trade" | "machining" | "wholesale" | "maintenance" | "logistics" | "packaging" | "engineering" | "facilities" | "it" | "recruitment" | "food";
  task: string;
  tasks: [string, string];
  scope: string;
  scopes: [string, string];
  team: string;
};

export type B2BContent = {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  navLabel: string;
  overview: { problem: string; solution: string; benefits: string[]; cta: string };
  heading: string;
  accent: string;
  lead: string;
  contact: string;
  audit: string;
  region: string;
  showcase: {
    label: string;
    scenes: Record<"construction" | "distribution" | "production", {
      label: string; title: string; text: string;
    }>;
  };
  example: {
    label: string;
    title: string;
    fields: { label: string; value: string }[];
    stages: [string, string, string];
  };
  answer: { title: string; text: string };
  capabilitiesTitle: string;
  capabilities: { title: string; text: string }[];
  sectorsTitle: string;
  sectorsIntro: string;
  demo: {
    label: string; title: string; sector: string; preview: string; handoff: string;
    team: string; show: string; edit: string; contact: string; allExamples: string;
  };
  sectors: { title: string; query: string; text: string; brief: BuyerBrief }[];
  search: { title: string; text: string; practices: { title: string; text: string }[]; note: string };
  project: { label: string; title: string; text: string; alt: string; details: string; live: string };
  processTitle: string;
  process: { title: string; text: string }[];
  faqTitle: string;
  faq: { q: string; a: string }[];
  linksTitle: string;
  links: { relaunch: string; automation: string; integrations: string; ai: string; pricing: string };
  close: { title: string; text: string };
};
