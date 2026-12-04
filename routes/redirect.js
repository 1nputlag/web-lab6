import { db } from '../db.js';
import { HttpError } from '../errors.js';

export async function followLink(req, res) {
    const row = await db.oneOrNone(
        'UPDATE links SET clicks = clicks + 1 WHERE code = $1 RETURNING target_url',
        [req.params.code]);
    if (!row) {
        throw new HttpError(404, 'not_found', `Посилання "${req.params.code}" не знайдено`);
    }
    res.redirect(302, row.target_url);
}