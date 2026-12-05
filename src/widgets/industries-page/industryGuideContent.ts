import type { AppLocale } from "@/i18n/routing";
import { getLocalizedHref, getLocalizedSlugHref } from "@/shared/lib/localizedPath";
import { getSeoIndustrySlugMap } from "@/widgets/seo-landing/phase4Content";

export const industryRoutes = {
  restaurant: "restaurant-website", hotel: "hotel-website", beauty: "beauty-studio-website",
  construction: "bauunternehmen-website", b2b: "b2b-website", craftsmen: "handwerker-website",
  glazier: "glaserei-website", serviceProvider: "dienstleister-website",
} as const;
export type IndustryKey = keyof typeof industryRoutes;
export const demoKeys = ["restaurant", "hotel", "beauty", "construction", "b2b"] as const;
export type DemoKey = typeof demoKeys[number];

export function industryHref(locale: AppLocale, key: IndustryKey) {
  const slugs = getSeoIndustrySlugMap(industryRoutes[key]);
  if (!slugs) throw new Error(`Missing industry slugs for ${key}`);
  return getLocalizedSlugHref(locale, "industries", slugs[locale]);
}
export function guideHref(locale: AppLocale) {
  return getLocalizedHref(locale, "industries") + "#industry-guide";
}
export function demoHref(locale: AppLocale, key: DemoKey) {
  return industryHref(locale, key) + "#industry-demo";
}

type GuideCopy = {
  title: string; home: string; browse: string;
  demos: Record<DemoKey, { name: string; title: string; text: string; action: string }>;
};

export const guideCopy = {
  de: {
    title: "Was soll Ihre Website für Sie übernehmen?",
    home: "Wie würde das für meinen Betrieb aussehen?",
    browse: "Branchenbeispiele vergleichen",
    demos: {
      restaurant: { name: "Restaurant", title: "Was gibt es heute Abend?", text: "Noch vor der Reservierung möchten Gäste Gerichte und Getränke sehen. Wechseln Sie in der digitalen Karte die Kategorie und öffnen Sie ein Gericht.", action: "Speisekarte ausprobieren" },
      hotel: { name: "Hotel", title: "Was bringt eine Direktbuchung?", text: "Geben Sie Buchungswert, Zahl der Portalbuchungen und Provisionssatz im Hotelrechner ein. So lässt sich abschätzen, welche Provision bei mehr Direktbuchungen entfallen könnte.", action: "Provision durchrechnen" },
      beauty: { name: "Beauty", title: "Ein freier Termin nach Feierabend", text: "Wählen Sie Behandlung, Fachkraft und Uhrzeit. Ihr Team sieht, wofür und bei wem Zeit eingeplant werden soll.", action: "Terminbuchung ausprobieren" },
      construction: { name: "Bau", title: "Ein Angebot mit weniger Rückfragen", text: "Klicken Sie Leistung, Objekt, Ort und Zeitraum an. Vergleichen Sie eine kurze telefonische Anfrage mit den Angaben, die Ihre Kalkulation über die Website erhält.", action: "Bauanfrage zusammenstellen" },
      b2b: { name: "B2B", title: "Was landet beim richtigen Vertriebsteam?", text: "Spielen Sie den Einkauf für eine von zwölf Branchen durch. Aus den gewählten Anforderungen entsteht ein Briefing für das zuständige Team.", action: "B2B-Anfrage ausprobieren" },
    },
  },
  en: {
    title: "What should your website handle?",
    home: "What would this look like for my business?",
    browse: "Compare industry examples",
    demos: {
      restaurant: { name: "Restaurant", title: "What’s on the menu tonight?", text: "Guests often choose a dish before they reserve a table. Browse the digital menu by category and open a dish to take a closer look.", action: "Explore the menu" },
      hotel: { name: "Hotel", title: "What is a direct booking worth?", text: "Adjust the booking value, portal bookings and commission in the hotel calculator. See how a shift towards direct bookings could affect commission costs.", action: "Try the commission calculator" },
      beauty: { name: "Beauty", title: "An appointment after closing time", text: "Choose a treatment, practitioner and time. See the information your team can use to plan the appointment.", action: "Try booking an appointment" },
      construction: { name: "Construction", title: "An estimate with fewer follow-up calls", text: "Select the work, property, location and timeframe. Compare a short phone enquiry with the details your estimating team receives through the website.", action: "Build a project enquiry" },
      b2b: { name: "B2B", title: "What reaches the right sales team?", text: "Act as a buyer in one of twelve industries. The requirements you choose become a brief for the team handling the enquiry.", action: "Try a B2B enquiry" },
    },
  },
  ru: {
    title: "Какую задачу вы доверили бы сайту?",
    home: "Как это выглядело бы в моём бизнесе?",
    browse: "Сравнить отраслевые примеры",
    demos: {
      restaurant: { name: "Ресторан", title: "Что заказать на ужин?", text: "Ещё до бронирования гости хотят увидеть блюда и напитки. Переключите категорию в цифровом меню и откройте понравившееся блюдо.", action: "Посмотреть меню глазами гостя" },
      hotel: { name: "Отель", title: "Сколько стоит прямое бронирование?", text: "Измените стоимость брони, количество заказов через площадку и ставку комиссии. Калькулятор покажет, как прямые бронирования могут повлиять на расходы.", action: "Рассчитать комиссию" },
      beauty: { name: "Салон", title: "Записаться, когда салон уже закрыт", text: "Выберите процедуру, мастера и время. Посмотрите, какие данные получит администратор для записи клиента.", action: "Попробовать запись" },
      construction: { name: "Стройка", title: "Смета без лишнего звонка", text: "Выберите работы, объект, место и сроки. Сравните короткий звонок с заявкой, в которой сметчик сразу видит исходные данные.", action: "Собрать заявку на работы" },
      b2b: { name: "B2B", title: "Что попадёт к нужному менеджеру?", text: "Пройдите путь закупщика в одной из двенадцати отраслей. По выбранным требованиям сайт соберёт задание для ответственного отдела.", action: "Попробовать B2B-заявку" },
    },
  },
} satisfies Record<AppLocale, GuideCopy>;
