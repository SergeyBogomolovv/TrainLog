# TrainLog

Личный дневник силовых тренировок на русском языке. Один проект Next.js App Router, TypeScript, Tailwind CSS, компоненты shadcn/ui и Radix, Recharts, Better Auth, Prisma и PostgreSQL. [Архитектура и хранение данных](docs/architecture.md).

## Быстрый запуск через Docker Compose

Установите Docker с Compose v2 или новее. Для Windows запустите Docker Desktop в режиме Linux-контейнеров. Команда `docker version` должна показать и клиент, и сервер.

1. В корне проекта скопируйте `.env.example` в `.env`, если локального файла ещё нет. Существующий файл не заменяйте.
2. Задайте разные случайные значения для POSTGRES_PASSWORD и BETTER_AUTH_SECRET. Для каждого отдельно выполните `openssl rand -hex 32` или `node -p "require('crypto').randomBytes(32).toString('hex')"`. Используйте hex без спецсимволов. Пароль базы применяется при первом создании тома.
3. Оставьте BETTER_AUTH_URL=http://localhost:3000 для локального запуска. При смене WEB_PORT измените и адрес. Compose сам формирует DATABASE_URL для внутреннего хоста db. Значение DATABASE_URL из .env используется только вне Compose.
4. Выполните в каталоге проекта следующие команды.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps -a
docker compose logs migrate web
```

Сервис migrate завершается с кодом 0 после применения миграций. Приложение доступно на [localhost:3000](http://localhost:3000). Привязка порта только к loopback. У PostgreSQL нет опубликованных портов. Именованные тома pgdata и photos сохраняются между пересборками. Остановка через `docker compose down` сохраняет тома. Флаг -v удаляет данные.

### Первый вход

При ALLOW_REGISTRATION=true нажмите «Зарегистрироваться». Логин длиной 3–32 символа может содержать русские и латинские буквы, цифры, точку, дефис и подчёркивание. Пароль от 10 до 128 символов. Сессия действует до 60 дней. После регистрации своих пользователей закройте регистрацию через ALLOW_REGISTRATION=false и выполните `docker compose up -d web`.

Каждый новый дневник пуст. Если у вас есть личный файл `private/full-body-ab.json`, сразу после регистрации откройте «Профиль» → «Импорт рекомендаций», выберите его, проверьте список и подтвердите. Для первого импорта нужна ревизия 1. Файл остаётся на устройстве владельца и не попадает в Git или Docker. Для пустого демонстрационного дневника можно использовать [пример](docs/examples/import.json).

Завершайте подход галочкой. Нажатие на номер подхода открывает RIR, тип и заметки. Для собственного веса введите 0. Таймер отключается кнопкой с часами. Черновик пишется на устройство, затем на сервер. При кратком обрыве связи продолжайте запись в открытой вкладке. Для входа после перезапуска, синхронизации и завершения нужна сеть. Не очищайте данные сайта до синхронизации. На общем устройстве завершите тренировку и выйдите из профиля.

### Обмен с ChatGPT

В профиле выберите период, скачайте JSON и скопируйте инструкцию. Файл отправляет сам пользователь. Прямых вызовов ИИ нет. После получения рекомендаций загрузите их в профиль. При конфликте ревизии запросите рекомендации по свежему экспорту. Для отката настроек откройте историю и сравните нужную версию.

- [Экспорт и расчёты](docs/export-format.md) · [Схема](docs/export.schema.json) · [Пример](docs/examples/export.json)
- [Импорт и версии](docs/import-format.md) · [Схема](docs/import.schema.json) · [Пример](docs/examples/import.json)
- [Инструкция для ChatGPT](docs/chatgpt-instructions.md)

## Разработка без Docker

Нужны Node.js 24 LTS, npm и отдельная база PostgreSQL 17. Заполните DATABASE_URL, BETTER_AUTH_URL, BETTER_AUTH_SECRET и ALLOW_REGISTRATION в .env. Фото сохраняются в PHOTO_DIR, по умолчанию в ./photos. Для разработки и Compose используйте разные каталоги данных. Не запускайте одновременно два сервера на одном порту.

```sh
npm ci
npx prisma generate
npm run db:deploy
npm run dev -- --hostname 127.0.0.1
```

Для новой миграции используйте `npx prisma migrate dev --name change_name` на отдельной базе разработки. Перед сборкой в Windows остановите dev-сервер, иначе библиотека Prisma может быть занята.

```sh
npm run check
npm test
npm run schemas
npm run build
```

Для E2E запустите приложение с отдельной тестовой базой, разрешённой регистрацией и установленным Chrome. В другом терминале выполните `npm run e2e`. Скрипт работает на localhost:3000, создаёт тестовые аккаунты, записи и тестовую фотографию, оставляет снимки в .local. Адрес меняется через TEST_URL, шаблон импорта через TEST_IMPORT. Не запускайте E2E на личной базе.

## Ubuntu, домен и HTTPS

Для действующего VPS используйте [инструкцию по обслуживанию](deploy/README.md). На нём уже работают предсобранные образы. Ниже описана самостоятельная установка со сборкой на другом сервере.

Установите Docker Engine, Compose и Caddy на хосте. Направьте A-запись домена на сервер, при наличии IPv6 настройте также AAAA. Разрешите входящие TCP 80 и 443 и сохраните доступ администратора по SSH. Укажите BETTER_AUTH_URL=https://log.example.org без завершающего слеша, заменив домен своим. Ограничьте доступ к файлу через `chmod 600 .env`. Запустите Compose, как описано выше.

Блок для /etc/caddy/Caddyfile при WEB_PORT=3000 и Caddy на том же сервере

```caddyfile
log.example.org {
    request_body {
        max_size 13MB
    }
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Real-IP {remote_host}
    }
}
```

Проверьте конфигурацию и перезагрузите Caddy.

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy управляет TLS. В приложении HTTPS-адрес включает Secure для cookie. Заголовок X-Real-IP перезаписывается прокси для ограничения попыток входа. Не открывайте веб-порт приложения напрямую наружу. Фотографии выдаются только авторизованному владельцу, не раздавайте том photos через веб-сервер.

На iPhone в Safari выберите «Поделиться» → «На экран „Домой“». Включите «Открыть как веб-приложение», если есть такой переключатель, и нажмите «Добавить». Если пункт скрыт, откройте «Редактировать действия». Инструкция также есть на странице входа и в профиле. На Android в Chrome используйте установку приложения из меню.

При запуске без сети появится экран повторного подключения. В уже открытой тренировке можно записывать подходы без связи. Service worker активируется в production и не кэширует дневник, API или фотографии.

Для проверки PWA на запущенной production-сборке установите Chrome и WebKit (`npx playwright install webkit`) и выполните `node scripts/pwa.mjs`. Скрипт проверяет манифест, значок, подсказку установки, запуск без сети в Chrome и отсутствие записей API в кэше. По умолчанию открывается localhost:3000. Можно указать HTTPS-адрес в TEST_URL. Тест не создаёт аккаунты.

Для проверки вёрстки выполните `node scripts/layout.mjs` с теми же браузерами. Скрипту нужна отдельная локальная сборка с открытой регистрацией на http://localhost:33117 или другом локальном адресе из TEST_URL. Он создаёт тестовые аккаунты и записи. На семи размерах окна WebKit и Chrome проверяют ширину полей, выравнивание даты, видимость действий и расстояние от подписей навигации до края экрана при прокрутке. Отступы экрана iPhone имитируются в тестовом браузере. Снимки сохраняются в .local/layout.

## Резервные копии и восстановление

Следующие команды для Bash на Ubuntu. Перед обновлением сохраните согласованную копию БД и каталога фото. Храните зашифрованные копии и секреты отдельно от сервера. Экспорт для ChatGPT не заменяет резервную копию.

```bash
set -e
umask 077
backup="$HOME/trainlog-backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup"
docker compose stop web
trap 'docker compose start web' EXIT
docker compose exec -T db pg_dump -U trainlog -d trainlog -Fc > "$backup/db.dump"
docker compose run --rm -T --no-deps web tar -C /app/photos -czf - . > "$backup/photos.tar.gz"
docker compose exec -T db pg_restore -l < "$backup/db.dump" >/dev/null
tar -tzf "$backup/photos.tar.gz" >/dev/null
docker compose start web
trap - EXIT
```

Восстанавливайте в новый проект с пустыми томами. Возьмите код сохранённой версии, подготовьте .env, задайте другой свободный WEB_PORT и соответствующий BETTER_AUTH_URL для проверки. Укажите каталог копии в backup. Используйте постоянное отдельное имя проекта для всех команд восстановления.

```bash
set -e
backup="$HOME/trainlog-backups/ИМЯ_КОПИИ"
docker compose -p trainlog-restore build
docker compose -p trainlog-restore up -d --wait db
docker compose -p trainlog-restore exec -T db pg_restore --exit-on-error --no-owner -U trainlog -d trainlog < "$backup/db.dump"
docker compose -p trainlog-restore run --rm -T --no-deps web tar -C /app/photos -xzf - < "$backup/photos.tar.gz"
docker compose -p trainlog-restore up -d
```

Проверьте вход, историю и несколько фотографий до переключения прокси. Исходные тома сохраняйте до окончания проверки.
