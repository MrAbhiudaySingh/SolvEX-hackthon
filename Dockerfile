# SolvEX: one container serving the Laravel API and the built React UI.

# 1) Build the React UI
FROM node:20-alpine AS ui
WORKDIR /ui
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# 2) Install PHP dependencies
FROM composer:2 AS vendor
WORKDIR /app
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction --no-progress
COPY backend/ ./
RUN composer dump-autoload --optimize --no-dev --no-scripts

# 3) Runtime: PHP 8.3 + Apache
FROM php:8.3-apache
RUN docker-php-ext-install opcache \
 && a2enmod rewrite headers \
 && printf 'opcache.enable=1\nopcache.validate_timestamps=0\nopcache.memory_consumption=128\nrealpath_cache_size=4096K\n' > /usr/local/etc/php/conf.d/zz-solvex.ini

WORKDIR /var/www/html
COPY --from=vendor /app ./
COPY --from=ui /ui/dist/ ./public/
RUN mv public/index.html resources/spa.html
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
COPY docker/start.sh /usr/local/bin/start-solvex
RUN sed -i 's/\r$//' /usr/local/bin/start-solvex && chmod +x /usr/local/bin/start-solvex \
 && rm -f bootstrap/cache/*.php \
 && chown -R www-data:www-data storage bootstrap/cache database

ENV PORT=10000
EXPOSE 10000
CMD ["start-solvex"]
