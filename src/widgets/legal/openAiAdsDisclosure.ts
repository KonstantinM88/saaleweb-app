import type { AppLocale } from "@/i18n/routing";
import type { LegalPageContent, LegalSection } from "./legalContent";

const disclosure: Record<AppLocale, LegalSection> = {
  de: {
    title: "Optionale Erfolgsmessung für ChatGPT Ads",
    paragraphs: [
      "Wenn die Integration aktiviert ist und Sie der separaten Option für ChatGPT-Werbemessung zustimmen, laden wir das OpenAI Measurement Pixel. Es ordnet erfolgreich abgesendete Anfragen einer Anzeige zu. Die Einwilligung in Google Analytics allein aktiviert dieses Pixel nicht. Ablehnung hat keinen Einfluss auf die Kontaktformulare. Über die Datenschutz-Einstellungen können Sie Ihre Auswahl jederzeit ändern.",
      "Der Browser verbindet sich mit bzrcdn.openai.com und bzr.openai.com. Dabei verarbeitet OpenAI technische Verbindungsdaten sowie die Website-Herkunft, den Ereigniszeitpunkt und Werbezuordnungskennungen. Das SDK verwendet die Erstanbieter-Cookies __oppref (bis zu 30 Tage) und __obref (bis zu 365 Tage); ein Widerruf deaktiviert die Messung und veranlasst das SDK zur Entfernung dieser Cookies. Ereignisse enthalten bei uns keine manuell übergebenen Formularinhalte oder Kontaktdaten. Nach Ihrer separaten Einwilligung kann das Pixel über Automatic Advanced Matching Kontaktangaben auf der Website erkennen, im Browser mit SHA-256 hashen und die gehashten Kennungen mit dem Ereignis an OpenAI übermitteln. Die Rohwerte dieser Kontaktangaben werden laut OpenAI durch Automatic Advanced Matching nicht übermittelt.",
      "Die optionale Messung setzt Ihre Einwilligung voraus. Informationen zu OpenAI als Empfänger, Datenverarbeitung und möglichen internationalen Übermittlungen finden Sie unter https://openai.com/policies/privacy-policy/. Eine Aktivierung ist keine Garantie für vollständige Werbezuordnung.",
    ],
  },
  en: {
    title: "Optional ChatGPT Ads measurement",
    paragraphs: [
      "When this integration is enabled and you consent to the separate ChatGPT advertising-measurement option, we load the OpenAI Measurement Pixel to attribute successfully submitted inquiries to ads. Consent to Google Analytics alone does not enable this pixel. Declining does not affect contact forms. You can change your choice through Privacy settings at any time.",
      "The browser connects to bzrcdn.openai.com and bzr.openai.com. OpenAI processes technical connection data, website origin, event time and advertising-attribution identifiers. The SDK uses the first-party cookies __oppref (up to 30 days) and __obref (up to 365 days); withdrawal disables measurement and instructs the SDK to remove these cookies. We do not manually pass form content or contact details in events. After your separate consent, Automatic Advanced Matching may detect contact details on the website, hash them in the browser using SHA-256 and send the hashed identifiers to OpenAI with the event. According to OpenAI, Automatic Advanced Matching does not transmit the raw values of these contact details.",
      "Optional measurement requires your consent. Information about OpenAI as a recipient, data processing and possible international transfers is available at https://openai.com/policies/privacy-policy/. Enabling this integration does not guarantee complete advertising attribution.",
    ],
  },
  ru: {
    title: "Необязательное измерение рекламы в ChatGPT",
    paragraphs: [
      "Если интеграция включена и вы отдельно согласились на измерение рекламы ChatGPT, мы загружаем OpenAI Measurement Pixel для связи успешно отправленных обращений с рекламой. Одного согласия на Google Analytics недостаточно. Отказ не влияет на контактные формы. Выбор можно изменить в настройках конфиденциальности в любой момент.",
      "Браузер подключается к bzrcdn.openai.com и bzr.openai.com. OpenAI обрабатывает технические данные соединения, источник сайта, время события и рекламные идентификаторы. SDK использует cookies первого лица __oppref (до 30 дней) и __obref (до 365 дней); отзыв согласия отключает измерение и передаёт SDK команду удалить эти cookies. Мы не передаём содержимое форм и контакты вручную в событиях. После отдельного согласия Automatic Advanced Matching может обнаруживать контактные данные на сайте, хешировать их в браузере с помощью SHA-256 и отправлять хешированные идентификаторы OpenAI вместе с событием. По информации OpenAI, Automatic Advanced Matching не передаёт исходные значения этих контактных данных.",
      "Необязательное измерение требует согласия. Сведения об OpenAI как получателе, обработке данных и возможной международной передаче: https://openai.com/policies/privacy-policy/. Включение этой интеграции не гарантирует полную атрибуцию рекламы.",
    ],
  },
};

export function withOpenAiAdsDisclosure(content: LegalPageContent, locale: AppLocale): LegalPageContent {
  if (process.env.NEXT_PUBLIC_OPENAI_ADS_ENABLED !== "true" || !/^[A-Za-z0-9_-]{8,100}$/.test(process.env.NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID?.trim() ?? "")) return content;
  return { ...content, updated: ({ de: "Stand: 2. Dezember 2026", en: "Updated: 2 December 2026", ru: "Обновлено: 2 декабря 2026" })[locale], sections: [...content.sections, disclosure[locale]] };
}
