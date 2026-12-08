// main.js — точка входу. Створює Express-застосунок, реєструє middleware і запускає HTTP-сервер.
// ПОРЯДОК app.use / app.get ВАЖЛИВИЙ: Express перевіряє обробники згори вниз,
// і перший, що відповів, завершує обробку запиту.
//
// dotenv/config читає файл .env і записує змінні в process.env (DB_HOST, DB_PASSWORD, PORT...).
// Це перший імпорт, тому змінні вже є, коли db.js створює підключення до бази.
import 'dotenv/config';
// fs — робота з файлами (потрібна, щоб прочитати openapi.yaml).
import fs from 'node:fs';
// express — веб-фреймворк: маршрути, middleware, req/res.
import express from 'express';
// swagger-ui-express — віддає сторінку Swagger UI на /docs.
import swaggerUi from 'swagger-ui-express';
// yaml — перетворює текст openapi.yaml на JS-об'єкт.
import YAML from 'yaml';
// db — спільний пул підключень до PostgreSQL (див. db.js).
import { db } from './db.js';
// HttpError — наш клас помилки зі статусом і кодом (див. errors.js).
import { HttpError } from './errors.js';
// Роутер з усіма операціями /api/links (див. routes/links.js).
import linksRouter from './routes/links.js';
// Обробник переходу за коротким посиланням (див. routes/redirect.js).
import { followLink } from './routes/redirect.js';

// Читаємо специфікацію OpenAPI один раз при старті сервера.
// new URL('./openapi.yaml', import.meta.url) — шлях відносно ЦЬОГО файлу, а не папки, з якої запущено node.
// Той самий файл — і документація, і основа Swagger UI (підхід design-first).
const spec = YAML.parse(fs.readFileSync(new URL('./openapi.yaml', import.meta.url), 'utf8'));

// Створюємо застосунок Express.
const app = express();
// Порт береться з .env (змінна PORT). Змінні середовища — рядки, тому Number(); якщо змінної немає — 8080.
const port = Number(process.env.PORT) || 8080;

// 1) Парсер JSON. Якщо в запиті є Content-Type: application/json, читає тіло і кладе об'єкт у req.body.
// Без цього заголовка тіло не розбирається і req.body = undefined (Express 5) → checkBody поверне 400.
// Зламаний JSON → помилка зі status 400 → обробник помилок унизу файлу.
// Стоїть ПЕРШИМ, бо маршрути нижче читають req.body.
app.use(express.json());

// 2) Swagger UI на /docs: swaggerUi.serve віддає файли інтерфейсу, setup(spec) — сторінку з нашою специфікацією.
app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));

// 3) Перевірка стану сервера і бази: найпростіший запит SELECT 1.
// База відповіла → 200 { status: 'ok', database: 'up' }.
// База недоступна → 503 Service Unavailable. Тут власний try/catch, бо 503 — очікувана відповідь,
// а не помилка, яку треба передавати в загальний обробник (той дав би 500).
app.get('/health', async (req, res) => {
    try {
        await db.one('SELECT 1 AS ok');
        res.json({ status: 'ok', database: 'up' });
    } catch (err) {
        res.status(503).json({ status: 'error', database: 'down' });
    }
});

// 4) Усі маршрути керування посиланнями. app.use з префіксом: усередині роутера шлях уже без '/api/links',
// тобто POST /api/links → router.post('/'), GET /api/links/abc → router.get('/:code').
app.use('/api/links', linksRouter);

// 5) Перехід за коротким посиланням: GET /pg-docs → followLink, req.params.code = 'pg-docs'.
// ':code' — параметр шляху; ловить будь-який ОДИН сегмент, тому стоїть ПІСЛЯ /docs, /health і /api/links.
// Якби він стояв вище, GET /health сприймався б як перехід за посиланням з кодом 'health' → 404.
app.get('/:code', followLink);

// 6) Жоден маршрут вище не відповів → 404 у нашому форматі { error, message }.
// Middleware без шляху спрацьовує на будь-який запит, тому він після всіх маршрутів.
app.use((req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Ресурс не знайдено' });
});

// 7) Обробник помилок. Має 4 параметри (err, req, res, next) — саме так Express відрізняє його від звичайного middleware.
// Сюди потрапляють: throw з маршрутів (Express 5 сам ловить помилки async-функцій) і помилки express.json().
// Стоїть ОСТАННІМ, щоб отримувати помилки з усіх маршрутів вище.
app.use((err, req, res, next) => {
    // Наша очікувана помилка (400 / 404 / 409): відповідаємо її статусом, кодом і повідомленням.
    if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.error, message: err.message });
    }
    // Помилки парсера express.json() (зламаний JSON, завелике тіло) мають err.status 4xx → відповідаємо 400 invalid_body.
    if (err.status >= 400 && err.status < 500) {
        return res.status(400).json({ error: 'invalid_body', message: 'Тіло запиту не є коректним JSON' });
    }
    // Усе інше — непередбачене (наприклад, база недоступна). Пишемо повну помилку в лог для себе
    // (видно в docker compose logs), а клієнту віддаємо 500 без подробиць, щоб не розкривати внутрішню будову.
    console.error(err);
    res.status(500).json({ error: 'internal_error', message: 'Внутрішня помилка сервера' });
});

// Запуск HTTP-сервера. У контейнері він слухає 8080; на Mac цей порт відкриває ports: 8080:8080 у compose.yaml.
app.listen(port, () => {
    console.log(`Сервер працює: http://localhost:${port}`);
    console.log(`Документація: http://localhost:${port}/docs`);
});