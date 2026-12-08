// routes/redirect.js — перехід за коротким посиланням: GET /:code.
// Це не частина /api: коротка адреса має бути короткою, напр. http://localhost:8080/pg-docs.
import { db } from '../db.js';
import { HttpError } from '../errors.js';

// Підключена в main.js як app.get('/:code', followLink). req.params.code — код із адреси.
export async function followLink(req, res) {
    // ОДИН запит робить дві речі: збільшує лічильник і повертає цільову адресу (RETURNING).
    // clicks = clicks + 1 рахує сама база, атомарно: два одночасні переходи дадуть +2.
    // Схема "прочитати clicks у JS → додати 1 → записати" могла б загубити клік (гонка).
    const row = await db.oneOrNone(
        'UPDATE links SET clicks = clicks + 1 WHERE code = $1 RETURNING target_url',
        [req.params.code]);
    // Коду немає → UPDATE не змінив жодного рядка і повернув null → 404. Лічильник ніде не змінився.
    if (!row) {
        throw new HttpError(404, 'not_found', `Посилання "${req.params.code}" не знайдено`);
    }
    // 302 Found + заголовок Location: браузер сам зробить новий запит на target_url.
    // 302 (тимчасове), а не 301 (постійне): 301 браузер кешує і далі йде напряму, минаючи сервер —
    // тоді clicks перестав би рахуватися, а зміна адреси через PATCH не діяла б на тих, хто вже переходив.
    res.redirect(302, row.target_url);
}