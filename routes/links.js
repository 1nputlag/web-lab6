// routes/links.js — керування посиланнями: усе, що під /api/links (CRUD).
// У main.js роутер підключено як app.use('/api/links', router), тому тут шляхи БЕЗ префікса:
// '/' = /api/links,  '/:code' = /api/links/:code.
// Усі обробники async: якщо всередині throw або запит до бази впав,
// Express 5 сам передає помилку в обробник помилок у main.js (try/catch не потрібен).
import express from 'express';
import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { checkBody, checkUrl, checkAlias, generateCode } from '../validation.js';

// Router — "міні-застосунок" зі своїми маршрутами, який потім підключається в app.
const router = express.Router();
// Код помилки PostgreSQL unique_violation: вставка code, який уже існує (порушення PRIMARY KEY).
const UNIQUE_VIOLATION = '23505';
// Скільки разів пробувати новий випадковий код, якщо стався збіг.
const MAX_ATTEMPTS = 5;

// Перетворює рядок таблиці на JSON для клієнта (схема Link в openapi.yaml).
// Назви в базі (target_url, created_at) відрізняються від назв в API (url, createdAt):
// зовнішній формат не залежить від структури таблиці.
function toLink(row, req) {
    return {
        code: row.code,
        url: row.target_url,
        // Повна коротка адреса з даних запиту: req.protocol = 'http', req.get('host') = 'localhost:8080'.
        shortUrl: `${req.protocol}://${req.get('host')}/${row.code}`,
        createdAt: row.created_at,
        clicks: row.clicks,
    };
}

// Однакова 404-помилка для GET, PATCH і DELETE.
function notFound(code) {
    return new HttpError(404, 'not_found', `Посилання "${code}" не знайдено`);
}

// INSERT ... RETURNING * — вставляє рядок і одразу повертає його повністю,
// разом з created_at і clicks, які база заповнила значеннями DEFAULT.
// $1, $2 — параметри: значення передаються окремо від SQL, тому SQL-ін'єкція неможлива.
function insertLink(code, url) {
    return db.one(
        'INSERT INTO links (code, target_url) VALUES ($1, $2) RETURNING *',
        [code, url]);
}

// GET /api/links — список усіх посилань, найновіші першими. 200 + масив (може бути порожнім).
router.get('/', async (req, res) => {
    // db.any — будь-яка кількість рядків, завжди масив.
    const rows = await db.any('SELECT * FROM links ORDER BY created_at DESC');
    res.json(rows.map((row) => toLink(row, req)));
});

// POST /api/links — створити посилання. Тіло: { "url": "...", "alias": "..." (необов'язково) }.
router.post('/', async (req, res) => {
    // Спершу перевірки: неправильний запит → 400 ще до звернення до бази.
    checkBody(req.body, ['url', 'alias']);
    const url = checkUrl(req.body.url);

    let row;
    // Варіант 1: клієнт сам запропонував alias.
    if (req.body.alias !== undefined) {
        const alias = checkAlias(req.body.alias);
        // Не робимо SELECT "чи вільний alias" перед INSERT: між ними інший запит міг би зайняти
        // той самий alias (гонка). Унікальність гарантує PRIMARY KEY, а ми ловимо його помилку.
        try {
            row = await insertLink(alias, url);
        } catch (err) {
            // Alias уже зайнятий → 409 Conflict: запит правильний, але конфліктує з даними на сервері.
            if (err.code === UNIQUE_VIOLATION) {
                throw new HttpError(409, 'alias_taken', `Alias "${alias}" уже зайнятий`);
            }
            // Будь-яка інша помилка (наприклад, база недоступна) — далі в обробник → 500.
            throw err;
        }
    } else {
        // Варіант 2: код генерує сервер. Цикл триває, доки row не отримано.
        for (let attempt = 1; !row; attempt++) {
            try {
                row = await insertLink(generateCode(), url);
            } catch (err) {
                // Збіг випадкового коду (дуже рідко) → наступна ітерація з новим кодом, клієнт нічого не помітить.
                // Якщо помилка інша або вичерпано 5 спроб — передаємо її далі (500).
                if (err.code !== UNIQUE_VIOLATION || attempt === MAX_ATTEMPTS) {
                    throw err;
                }
            }
        }
    }

    // 201 Created + заголовок Location з адресою нового ресурсу + сам ресурс у тілі.
    res.status(201)
        .location(`/api/links/${row.code}`)
        .json(toLink(row, req));
});

// GET /api/links/:code — інформація про одне посилання. Лічильник НЕ змінюється (на відміну від GET /:code).
router.get('/:code', async (req, res) => {
    // oneOrNone: 1 рядок → об'єкт, 0 рядків → null.
    const row = await db.oneOrNone('SELECT * FROM links WHERE code = $1', [req.params.code]);
    if (!row) {
        throw notFound(req.params.code);
    }
    res.json(toLink(row, req));
});

// PATCH /api/links/:code — змінити цільову адресу. Тіло: { "url": "..." }.
// PATCH, а не PUT: змінюємо лише одне поле; code, created_at і clicks визначає сервер.
router.patch('/:code', async (req, res) => {
    checkBody(req.body, ['url']);
    const url = checkUrl(req.body.url);
    // UPDATE ... RETURNING * повертає оновлений рядок; якщо такого коду немає — null → 404.
    const row = await db.oneOrNone(
        'UPDATE links SET target_url = $2 WHERE code = $1 RETURNING *',
        [req.params.code, url]);
    if (!row) {
        throw notFound(req.params.code);
    }
    res.json(toLink(row, req));
});

// DELETE /api/links/:code — видалити посилання.
router.delete('/:code', async (req, res) => {
    // db.result повертає повну відповідь бази; rowCount — скільки рядків видалено (1 або 0).
    const result = await db.result('DELETE FROM links WHERE code = $1', [req.params.code]);
    if (result.rowCount === 0) {
        throw notFound(req.params.code);
    }
    // 204 No Content: успішно, тіла немає (.end() завершує відповідь без тіла).
    // Повторний DELETE того самого коду дасть 404 — стан сервера той самий, тож ідемпотентність не порушена.
    res.status(204).end();
});

// Експорт за замовчуванням: у main.js імпортується як linksRouter.
export default router;