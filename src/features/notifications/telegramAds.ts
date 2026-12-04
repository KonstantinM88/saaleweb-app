import "server-only";

import { fetchOpenAiAdsSnapshot, type AdsDay, type AdsDelivery, type OpenAiAdsSnapshot } from "@/features/analytics/openaiAdsReporting";
import { shortCalendarDate } from "@/shared/lib/reportCalendar";
import { conversionsConfiguration, conversionsHealth } from "@/features/analytics/openaiConversions";
import { prisma } from "@/lib/prisma";

const number = (value: number | null) => value === null ? "нет данных" : new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value);

export function formatOpenAiAdsReport(snapshot: OpenAiAdsSnapshot): string {
  const heading = "📣 ChatGPT Ads — SaaleWeb";
  if (!snapshot.configured) return `${heading}\n• Отчёт не подключён: нужны серверные OPENAI_ADS_API_KEY, OPENAI_ADS_ACCOUNT_ID и OPENAI_ADS_CAMPAIGN_ID.`;
  if (snapshot.unavailable || !snapshot.campaign) return `${heading}\n• API отчётов временно недоступен. Проверьте доступ и настройки аккаунта; это не нулевые результаты.`;
  const money = (value: number | null) => value === null ? "нет данных" : new Intl.NumberFormat("ru-RU", { style: "currency", currency: snapshot.currency }).format(value);
  const metrics = (row: AdsDelivery, leads?: number | null) => [
    `показы ${number(row.impressions)}`, `клики ${number(row.clicks)}`, `расход ${money(row.spend)}`,
    ...(leads !== undefined ? [`заявки Ads ${number(leads)}`] : []),
  ].join(" · ");
  const total = (days: AdsDay[], key: "impressions" | "clicks" | "spend" | "leads") =>
    days.length && days.every((day) => day[key] !== null) ? days.reduce((sum, day) => sum + day[key]!, 0) : null;
  const summarize = (days: AdsDay[]) => metrics({ impressions: total(days, "impressions"), clicks: total(days, "clicks"), spend: total(days, "spend"), cpc: null }, total(days, "leads"));
  const dateTime = (seconds: number) => new Intl.DateTimeFormat("ru-RU", { timeZone: snapshot.timeZone, dateStyle: "short", timeStyle: "short" }).format(new Date(seconds * 1000));
  const { campaign } = snapshot;
  const dailyBudget = campaign.budget.daily_spend_limit_micros;
  const budget = dailyBudget != null ? `${money(dailyBudget / 1_000_000)} в день`
    : campaign.budget.lifetime_spend_limit_micros != null ? `${money(campaign.budget.lifetime_spend_limit_micros / 1_000_000)} на весь срок` : "нет данных";
  const scheduled = campaign.start_time != null && campaign.start_time * 1000 > snapshot.asOf.getTime();
  const ended = campaign.end_time != null && campaign.end_time * 1000 <= snapshot.asOf.getTime();
  const status = ended ? "период завершён" : campaign.status === "active" ? scheduled ? "запланирована; показы ещё не начались по расписанию" : "включена; фактические показы смотрите ниже" : campaign.status === "paused" ? "приостановлена" : "не активна";
  const week = snapshot.days.slice(-7), previous = snapshot.days.slice(0, 7);
  const yesterday = snapshot.days.at(-1), before = snapshot.days.at(-2);
  const clickMax = Math.max(1, ...week.map((day) => day.clicks ?? 0));
  return [
    heading, `• Статус: ${status}`, `• Бюджет: ${budget}`,
    ...(campaign.start_time != null ? [`• Начало: ${dateTime(campaign.start_time)}`] : []),
    ...(campaign.end_time != null ? [`• Окончание: ${dateTime(campaign.end_time)} (конец периода)`] : []),
    `🕘 Часовой пояс: ${snapshot.timeZone}`, "",
    `Сегодня ${shortCalendarDate(snapshot.today)} — неполный день`,
    ...(snapshot.todayThrough ? [`До ${new Intl.DateTimeFormat("ru-RU", { timeZone: snapshot.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(snapshot.todayThrough)}: ${metrics(snapshot.todayDelivery ?? { impressions: null, clicks: null, spend: null, cpc: null })}`] : ["• Завершённых часов пока нет."]),
    "• Сегодняшние конверсии ещё не оцениваем.", "",
    ...(yesterday ? [`Вчера ${shortCalendarDate(yesterday.date)}: ${metrics(yesterday, yesterday.leads)}`, ...(yesterday.cpc !== null && (yesterday.clicks ?? 0) > 0 ? [`• CPC по API: ${money(yesterday.cpc)}`] : [])] : []),
    ...(before ? [`Позавчера ${shortCalendarDate(before.date)}: ${metrics(before, before.leads)}`] : []), "",
    `7 завершённых дней: ${summarize(week)}`,
    `Предыдущие 7 дней: ${summarize(previous)}`, "",
    "Клики по дням (каждая строка — завершённый день):",
    ...week.map((day) => `${shortCalendarDate(day.date)} ${day.clicks === null ? "? нет данных" : `${"▰".repeat(Math.round(day.clicks / clickMax * 8)) || "·"} ${number(day.clicks)}`}`), "",
    ...(!snapshot.conversionsAvailable ? ["⚠️ Отчёт конверсий недоступен; число заявок Ads не подменено нулём."] : []),
    "Заявки Ads = lead_created, приписанные OpenAI рекламе (30 дней после клика / 1 день после показа; дата рекламного взаимодействия).",
    "Конверсии обрабатываются ежедневно: дайте данным минимум сутки, последние дни могут пересчитываться. Расход тоже может обновляться позже кликов.",
    "Обычные заявки сайта и тестовый Pixel не равны рекламным конверсиям. Пустой ответ API = нет данных, не доказанный ноль.",
  ].join("\n");
}

export async function buildOpenAiAdsReport(now = new Date()): Promise<string> {
  const report = formatOpenAiAdsReport(await fetchOpenAiAdsSnapshot(now));
  const config = conversionsConfiguration();
  if (!config.enabled) return `${report}\n\nСерверный CAPI: выключен.`;
  if (!config.configured) return `${report}\n\n⚠️ Серверный CAPI включён, но конфигурация неполна. Проверьте ключ и Pixel.`;
  try {
    return `${report}\n\n${formatConversionsHealth(await conversionsHealth(prisma))}`;
  } catch { return `${report}\n\n⚠️ Состояние очереди CAPI недоступно; это не ноль событий.`; }
}

export function formatConversionsHealth(health: Awaited<ReturnType<typeof conversionsHealth>>) {
  if (health.corrupt) return "⚠️ Очередь CAPI повреждена: отправка остановлена, требуется проверка.";
  return [
    "Серверный CAPI — очередь за последние 7 дней:",
    `• Принято API: ${health.sent} · ожидают: ${health.pending} · ошибки/истекли: ${health.failed} · отменено: ${health.cancelled}`,
    ...(health.lastAcceptedAt ? [`• Последний приём API: ${new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" }).format(new Date(health.lastAcceptedAt))}`] : ["• Серверных событий, принятых API, пока нет."]),
    ...(health.lastFailureStatus != null ? [`• Последняя ошибка HTTP: ${health.lastFailureStatus || "сеть"}`] : []),
    "Приём API не означает рекламную атрибуцию. Pixel и CAPI используют общий ID; не складывайте их показатели.",
  ].join("\n");
}
