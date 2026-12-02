import 'dotenv/config';
import express from 'express';
import pgPromise from 'pg-promise';

const pgp = pgPromise();
const db = pgp({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectionTimeoutMillis: 3000,
});

const app = express();
const port = Number(process.env.PORT) || 8080;

app.get('/health', async (req, res) => {
    try {
        await db.one('SELECT 1 AS ok');
        res.json({ status: 'ok', database: 'up' });
    } catch (err) {
        res.status(503).json({ status: 'error', database: 'down' });
    }
});

app.listen(port, () => {
    console.log(`Сервер працює: http://localhost:${port}`);
});