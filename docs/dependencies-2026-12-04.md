# Обновление уязвимых зависимостей — 4 декабря 2026

## Область изменений

Локальное обновление перед публикацией Conversions API. Изменены `package.json`
и `package-lock.json`; существующие изменения CAPI сохранены. Схема Prisma,
миграции, почтовые настройки и рекламная кампания не менялись.

| Пакет | До | После | Где используется |
| --- | --- | --- | --- |
| cross-spawn | 7.0.6 | 7.1.2 | ESLint, Prisma dev, цепочка Vercel Blob |
| undici | 6.29.1 | 6.29.2 | Vercel Blob |
| flatted | 3.4.4 | 3.6.1 | кеш ESLint |
| mysql2 | 3.24.5 | 3.26.1 | инструменты Prisma; приложение использует PostgreSQL |
| nodemailer | 10.2.1 | 10.6.3 | общий SMTP-транспорт сайта |

Для транзитивных пакетов сохранён принятый в проекте механизм точных `overrides`.
Обновление mysql2 также обновило sql-escaper 1.5.2 → 1.10.3 и удалило больше
не требующийся named-placeholders. Другие зависимости в lockfile не обновлялись.
Все выбранные версии поддерживают используемый Node.js 22.14.0; Next.js 16.4.6,
React и Prisma 7.10.1 сохранены. Принудительный `npm audit fix --force` не применялся.

## Сверка с сообщениями разработчиков

- [cross-spawn security advisories](https://github.com/moxystudio/node-cross-spawn/security/advisories):
  исправления инъекций Windows вошли в 7.1.0/7.1.1; выбран 7.1.2,
  который также исправляет регрессию поиска batch-файлов через PATH.
- [Undici 6.29.2](https://github.com/nodejs/undici/releases/tag/v6.29.2):
  исправлены три high и одна low уязвимости ветки 6.x — TLS/redirect,
  HTTP/1.1 parser DoS, TLS options EnvHttpProxyAgent и proxy credentials.
- [flatted GHSA-2pmx-fqfh-7m9p](https://github.com/WebReflection/flatted/security/advisories/GHSA-2pmx-fqfh-7m9p):
  исправление опубликовано в 3.5.0; установлена более новая 3.6.1.
- [mysql2 SQL injection](https://github.com/sidorares/node-mysql2/security/advisories/GHSA-f763-mv98-7rv9):
  исправление в 3.25.0. Дополнительная
  [защита RSA public-key retrieval](https://github.com/sidorares/node-mysql2/security/advisories/GHSA-cc6q-ch5m-cffx)
  появилась в 3.26.0; выбрана 3.26.1 с последующими исправлениями.
  Приложение не подключается к MySQL; поведение PostgreSQL не меняется.
- [Nodemailer GHSA-w5r8-mmxv-957g](https://github.com/nodemailer/nodemailer/security/advisories/GHSA-w5r8-mmxv-957g):
  актуальный патч уже **10.6.3**, хотя на скриншоте исправление ещё отсутствует.
  Наш SMTP-транспорт не включает `attachDataUrls` и не принимает произвольные
  вложения; установлен патч библиотеки, а не только обход условия уязвимости.

До обновления npm audit сообщал об одном critical-пакете cross-spawn (две
записи advisories), тогда как панель на скриншоте показывала 14 предупреждений.
Это разные источники и момент обновления базы: одного npm audit недостаточно
для проверки свежих предупреждений. Видимые уязвимые версии проверены отдельно.
Впоследствии в hPanel прочитана и вторая страница: mysql2
GHSA-mccj-fxgw-vqw2 и GHSA-cc6q-ch5m-cffx (патч 3.26.0), Undici
CVE-2026-144348 (6.29.2), flatted GHSA-rpvg-j7px-h4mj (3.5.0).
Дополнительно сверены сообщения разработчиков:
[mysql2](https://github.com/sidorares/node-mysql2/security/advisories/GHSA-mccj-fxgw-vqw2),
[flatted](https://github.com/WebReflection/flatted/security/advisories/GHSA-rpvg-j7px-h4mj),
[flatted reviver](https://github.com/WebReflection/flatted/security/advisories/GHSA-362p-2g6x-jgj9).
Установленные версии выше опубликованных порогов исправления всех 14 строк
прочитанного отчёта. Это сверка версий, а не новый production-скан: панель всё
ещё анализирует старое развёртывание (скан 4 декабря 21:02). После публикации
нужен повторный скан панели на новом lockfile.

Артефакты аудита:

- `docs/audits/2026-12-04-npm-audit-before.json`: 1 critical-пакет.
- `docs/audits/2026-12-04-npm-audit-after.json`: 0 уязвимостей.
- `docs/audits/2026-12-04-npm-audit-production.json`: 0 уязвимостей.

## Проверки

- `npm install`: PASS, postinstall/Prisma Client generation PASS.
- `npm ls cross-spawn undici flatted mysql2 nodemailer --all`: PASS;
  старых копий этих пяти пакетов нет.
- Conversions API: 16 интеграционных сценариев PASS, отдельная локальная БД,
  подменённые SMTP/CAPI, включая параллельные процессы и контактные формы.
- Подписка: 13 сценариев PASS, отдельная локальная БД, SMTP/CAPTCHA подменены;
  проверены OFF, Double-Opt-In, ограничения, подтверждение/отписка и контактная почта.
- Pixel: 12 сценариев + OFF PASS; рекламный отчёт: 12 PASS;
  Telegram/GA4: 10 PASS; attribution PASS. Внешние отправки подменены.
- Реальная MIME-компиляция Nodemailer 10.6.3: PASS с `streamTransport`,
  тестовым адресом `example.test`, DE subject/text/html; без SMTP/сети.
- Финальные проверки строго последовательно: `npm run typecheck`,
  `npm run lint`, `npm run build` (Webpack): PASS, 250 страниц.
  Существующие предупреждения Edge Runtime и кеша next-intl некритические.
- После сборки шесть DE/EN/RU контактных/privacy URL: HTTP200;
  read-only CAPI health: HTTP200, disabled, corrupt=false.
  Первоначальная проверка health ошибочно читала `enabled` из корня ответа;
  фактическое поле — `health.enabled`. После исправления проверки PASS,
  API/код приложения не менялись.
- 122 клиентских JS/JSON/map-файла проверены: оба фактических серверных
  рекламных ключа отсутствуют. `.env` и `.env.local` игнорируются Git.
- Изолированный preview восстановлен на `http://localhost:3198`,
  CAPI OFF, Telegram отключён, SMTP синтетический; его тестовая очередь
  относится только к БД `capi_integration_test`. Реальных отправок не было.
  Проект Glockengold на3000/PID11440 сохранён. Локальный тестовый PostgreSQL
  подписки на55439 остановлен после проверок; тестовая БД CAPI на55441
  остаётся для preview. Временные кластеры рекурсивно не удалялись.

## Отдельная граница: Node.js

Первоначальная локальная проверка использовала Node.js **22.14.0** со встроенным
Undici **6.21.1**. Затем владелец явно запросил обновление Node.js.
Официальный MSI **22.23.5 x64** скачан с nodejs.org; SHA256 совпал с
SHASUMS256.txt, Authenticode Valid / OpenJS Foundation. Установка завершилась
успешно (MSI MainEngineThread 0); версия реального исполняемого файла и запись
Windows Uninstall подтверждают **22.23.5**. Npm остался **11.21.2**.
`.nvmrc` фиксирует рекомендуемую локальную версию 22.23.5; само наличие этого
файла не меняет Hostinger и не переключает уже работающие процессы.

Новый runtime включает Undici **6.29.1**, поэтому
`overrides.undici` обновляет npm-копию Vercel Blob, но **не** встроенный `fetch`
Node.js. Поэтому нулевой npm audit не означает отсутствие уязвимостей самого
runtime. Актуальный опубликованный релиз ветки 22.x на момент проверки —
[22.23.5 (security release, 11 ноября)](https://nodejs.org/en/blog/release/v22.23.5).
На Hostinger нужно проверить фактическую полную версию Node и использовать
последний доступный security patch совместимой ветки. Исправления Undici,
опубликованные 4 декабря, также требуют соответствующего обновления Node,
когда они включены в runtime; установка npm-пакета сама по себе этого не делает.
Системный Node обновлён; окружение Hostinger не менялось. При попытке перейти
из hPanel к параметрам приложения Computer Use остановил работу, поскольку
не смог надёжно определить текущий URL; обход не выполнялся. Фактическая
полная версия runtime Hostinger не подтверждена.

Журнал npm `2026-12-04T20_39_48_260Z-debug-0.log` подтверждает Node22.23.5 и
причину ENOENT: команда была запущена из `D:\projects\saaleweb-app`, где
`package.json` отсутствует. Корень приложения — вложенная
`D:\projects\saaleweb-app\saaleweb-app`.

Правильные команды Git Bash:

```bash
cd /d/projects/saaleweb-app/saaleweb-app
npm run build
```

Повторная проверка после обновления Node: 16 изолированных CAPI-сценариев,
typecheck и lint PASS. Владелец параллельно запустил build из правильного
каталога; вторая сборка агентом не запускалась. Свежий журнал npm
`2026-12-04T20_42_24_028Z-debug-0.log` подтверждает правильный cwd,
Node22.23.5 и `verbose exit 0`. BUILD_ID обновлён. Совместимость проекта с новой
версией Node подтверждена; это не подтверждение обновления runtime Hostinger.

Оценка: лучше безопасность при ограниченном объёме изменений и сохранении
существующего стека. Остаточный риск — изменения сторонних библиотек и отличие
окружения Hostinger от Windows; production deploy и повторный скан хостинга
этими локальными проверками не подтверждаются. Коммит и полный пуш выполняются
отдельным этапом по запросу владельца; результат проверяется по удалённым SHA.
Пуш может запустить автоматический деплой, но сам по себе не подтверждает его успех.
