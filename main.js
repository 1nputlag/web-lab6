import 'dotenv/config';
import fs from 'node:fs';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { db } from './db.js';
import { HttpError } from './errors.js';
import linksRouter from './routes/links.js';
import { followLink } from './routes/redirect.js';

const spec = YAML.parse(fs.readFileSync(new URL('./openapi.yaml', import.meta.url), 'utf8'));

const app = express();
const port = Number(process.env.PORT) || 8080;

app.use(express.json());

app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));

app.get('/health', async (req, res) => {
    try {
        await db.one('SELECT 1 AS ok');
        res.json({ status: 'ok', database: 'up' });
    } catch (err) {
        res.status(503).json({ status: 'error', database: 'down' });
    }
});

app.use('/api/links', linksRouter);

app.get('/:code', followLink);

app.use((req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Ресурс не знайдено' });
});

app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.error, message: err.message });
    }
    if (err.status >= 400 && err.status < 500) {
        return res.status(400).json({ error: 'invalid_body', message: 'Тіло запиту не є коректним JSON' });
    }
    console.error(err);
    res.status(500).json({ error: 'internal_error', message: 'Внутрішня помилка сервера' });
});

app.listen(port, () => {
    console.log(`Сервер працює: http://localhost:${port}`);
    console.log(`Документація: http://localhost:${port}/docs`);
});