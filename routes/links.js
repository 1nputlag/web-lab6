import express from 'express';
import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { checkBody, checkUrl, checkAlias, generateCode } from '../validation.js';

const router = express.Router();
const UNIQUE_VIOLATION = '23505';
const MAX_ATTEMPTS = 5;

function toLink(row, req) {
    return {
        code: row.code,
        url: row.target_url,
        shortUrl: `${req.protocol}://${req.get('host')}/${row.code}`,
        createdAt: row.created_at,
        clicks: row.clicks,
    };
}

function notFound(code) {
    return new HttpError(404, 'not_found', `Посилання "${code}" не знайдено`);
}

function insertLink(code, url) {
    return db.one(
        'INSERT INTO links (code, target_url) VALUES ($1, $2) RETURNING *',
        [code, url]);
}

router.get('/', async (req, res) => {
    const rows = await db.any('SELECT * FROM links ORDER BY created_at DESC');
    res.json(rows.map((row) => toLink(row, req)));
});

router.post('/', async (req, res) => {
    checkBody(req.body, ['url', 'alias']);
    const url = checkUrl(req.body.url);

    let row;
    if (req.body.alias !== undefined) {
        const alias = checkAlias(req.body.alias);
        try {
            row = await insertLink(alias, url);
        } catch (err) {
            if (err.code === UNIQUE_VIOLATION) {
                throw new HttpError(409, 'alias_taken', `Alias "${alias}" уже зайнятий`);
            }
            throw err;
        }
    } else {
        for (let attempt = 1; !row; attempt++) {
            try {
                row = await insertLink(generateCode(), url);
            } catch (err) {
                if (err.code !== UNIQUE_VIOLATION || attempt === MAX_ATTEMPTS) {
                    throw err;
                }
            }
        }
    }

    res.status(201)
        .location(`/api/links/${row.code}`)
        .json(toLink(row, req));
});

router.get('/:code', async (req, res) => {
    const row = await db.oneOrNone('SELECT * FROM links WHERE code = $1', [req.params.code]);
    if (!row) {
        throw notFound(req.params.code);
    }
    res.json(toLink(row, req));
});

router.patch('/:code', async (req, res) => {
    checkBody(req.body, ['url']);
    const url = checkUrl(req.body.url);
    const row = await db.oneOrNone(
        'UPDATE links SET target_url = $2 WHERE code = $1 RETURNING *',
        [req.params.code, url]);
    if (!row) {
        throw notFound(req.params.code);
    }
    res.json(toLink(row, req));
});

router.delete('/:code', async (req, res) => {
    const result = await db.result('DELETE FROM links WHERE code = $1', [req.params.code]);
    if (result.rowCount === 0) {
        throw notFound(req.params.code);
    }
    res.status(204).end();
});

export default router;