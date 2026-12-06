# Сервіс скорочення посилань (ЛР6)

Express.js 5 + PostgreSQL у Docker. API описано у файлі `openapi.yaml` (OpenAPI 3.1),
документація Swagger UI будується з нього під час запуску сервера.

## Запуск

1. Встановіть Docker Desktop.
2. Склонуйте репозиторій і перейдіть у теку:
   ```bash
   git clone https://github.com/1nputlag/web-lab6.git
   cd web-lab6
   ```
3. Створіть `.env` за зразком і впишіть значення
   (`DB_HOST=db`, `DB_PORT=5432`, `DB_NAME=shortener`, `DB_USER=postgres`, свій `DB_PASSWORD`, `PORT=8080`):
   ```bash
   cp .env.sample .env
   ```
4. Запустіть сервер і базу однією командою:
   ```bash
   docker compose up --build
   ```

## Адреси

- Документація Swagger UI: http://localhost:8080/docs
- API: http://localhost:8080/api/links
- Стан сервісу: http://localhost:8080/health
- Коротке посилання: http://localhost:8080/{code}

## Зупинка

- `docker compose down` зупиняє контейнери, дані бази зберігаються в томі `db-data`.
- `docker compose down --volumes` видаляє і том: база створиться заново з `initdb.sql`.
