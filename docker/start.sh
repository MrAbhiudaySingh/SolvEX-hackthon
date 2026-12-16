#!/bin/sh
# Container start-up: write .env, create + seed the SQLite demo database, start Apache.
set -e
cd /var/www/html

PORT="${PORT:-10000}"
URL="${RENDER_EXTERNAL_URL:-${APP_URL:-http://localhost:$PORT}}"
echo "Listen ${PORT}" > /etc/apache2/ports.conf
export PORT   # used by the VirtualHost in apache.conf

KEY="${APP_KEY:-}"
if [ -z "$KEY" ]; then
  KEY="base64:$(head -c 32 /dev/urandom | base64)"
fi

cat > .env <<ENV
APP_NAME=SolvEX
APP_ENV=production
APP_DEBUG=${APP_DEBUG:-false}
APP_KEY=${KEY}
APP_URL=${URL}
FRONTEND_URL=${URL}
APP_TIMEZONE=${APP_TIMEZONE:-Asia/Kolkata}
LOG_CHANNEL=stderr
LOG_LEVEL=warning
DB_CONNECTION=sqlite
SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync
ENV

php artisan package:discover --ansi

# Free hosting has no persistent disk: build a fresh demo database on every start.
if [ ! -f database/database.sqlite ] || [ "${RESEED_ON_START:-true}" = "true" ]; then
  rm -f database/database.sqlite
  touch database/database.sqlite
  php artisan migrate:fresh --seed --force
fi

php artisan config:cache
php artisan route:cache
chown -R www-data:www-data storage bootstrap/cache database

echo "SolvEX is starting on port ${PORT} at ${URL}"
exec apache2-foreground
