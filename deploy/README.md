# TrainLog на VPS

Рабочий каталог `/opt/trainlog`. На хосте Ubuntu 24.04 работают UFW, Docker и Caddy. Контейнеры web и db запускаются автоматически, migrate завершает работу после миграций. Публичный адрес [train.grekassoq.space](https://train.grekassoq.space). Caddy получает и продлевает сертификат через ACME Let's Encrypt. Конфигурация в `/etc/caddy/Caddyfile`.

В каталоге приложения лежат compose.yaml и compose.production.yaml. Серверный .env задаёт COMPOSE_FILE=compose.yaml:compose.production.yaml и COMPOSE_PROJECT_NAME=trainlog. Храните его отдельно, с правами 600. Не переносите локальный .env на сервер. Порт приложения доступен через 127.0.0.1:3000. PostgreSQL 17 использует внутреннюю сеть Docker. Данные в томах trainlog_pgdata и trainlog_photos. Не удаляйте тома при обновлениях.

## Проверка и обновление

Выполняйте команды на VPS через существующий ключ SSH. Вход по паролю отключён. Перед заменой ключа сначала проверьте новый ключ из второй сессии.

```bash
cd /opt/trainlog
docker compose ps -a
docker compose logs --tail 50 web migrate
systemctl status caddy trainlog-backup.timer
df -h /
```

Сборка производится на локальной машине под linux/amd64. В Bash или PowerShell 7.4+ с поддержкой бинарных каналов между нативными программами выполните из корня репозитория

```sh
docker compose build
docker image save trainlog-web:latest trainlog-migrate:latest | ssh root@train.grekassoq.space 'docker load'
```

Если конфигурации изменились, перенесите compose.yaml и deploy/compose.production.yaml в /opt/trainlog. Для обновления Caddy отдельно проверьте файл через caddy validate перед перезагрузкой службы. На VPS выполните

```bash
cd /opt/trainlog
systemctl start trainlog-backup.service
docker compose config --quiet
docker compose up -d --no-build
docker compose ps -a
docker compose logs --tail 25 migrate
curl -fsS https://train.grekassoq.space/api/auth
```

При смене ALLOW_REGISTRATION в /opt/trainlog/.env пересоздайте web командой `docker compose up -d --no-build --no-deps web`. Обновления безопасности Ubuntu выполняются автоматически. Образы Docker обновляются при сборке и развёртывании. Следите за свободным местом перед обновлениями образов.

## Резервирование

Служба trainlog-backup.timer запускает /opt/trainlog/backup.sh ежедневно в 01:15 UTC (04:15 Москвы). Каталог /var/backups/trainlog/<время UTC> содержит db.dump и photos/. Снимки старше семи суток удаляются после успешного создания нового. Фото неизменяемы, поэтому используются жёсткие ссылки в пределах одного диска. Дамп проверяется через pg_restore -l. Снимки сохраняются без остановки сайта, возможны лишние файлы при одновременном удалении фото.

Копии на диске VPS не защищают от потери самого сервера. Для независимого архива скопируйте выбранный db.dump и архив photos, созданный командой ниже, на отдельное защищённое хранилище. Отдельно сохраните серверные секреты.

```bash
umask 077
cd /var/backups/trainlog/ИМЯ_СНИМКА
tar -C photos -czf /root/photos.tar.gz .
```

Для восстановления следуйте разделу [резервного копирования](../README.md#резервные-копии-и-восстановление) в новом пустом окружении. Для продакшн-конфигурации нужен предварительный docker load тех же образов вместо сборки на VPS. Не переключайте сайт до проверки восстановленного дневника.
