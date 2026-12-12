#!/usr/bin/env bash
set -euo pipefail
umask 077
cd /opt/trainlog
root=/var/backups/trainlog
install -d -m 700 "$root"
exec 9>/run/trainlog-backup.lock
flock -n 9
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp -d "$root/.partial-XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
photos=$(docker volume inspect trainlog_photos --format '{{.Mountpoint}}')
test -d "$photos"
test "$(stat -c %d "$photos")" = "$(stat -c %d "$root")"
mkdir "$tmp/photos"
# Photos are immutable UUID files. Link before and after the database snapshot
# to retain both deleted files and photos uploaded while pg_dump was running.
cp -al "$photos/." "$tmp/photos/"
docker compose exec -T db pg_dump -U trainlog -d trainlog -Fc > "$tmp/db.dump"
cp -al --update=none "$photos/." "$tmp/photos/"
docker compose exec -T db pg_restore -l < "$tmp/db.dump" >/dev/null
test ! -e "$root/$stamp"
mv -- "$tmp" "$root/$stamp"
trap - EXIT
find "$root" -mindepth 1 -maxdepth 1 -type d -name '????????T??????Z' -mtime +6 -exec rm -rf -- {} +
echo "TrainLog snapshot $stamp verified"
