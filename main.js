import express from 'express';

const app = express();
const port = Number(process.env.PORT) || 8080;

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

app.listen(port, () => {
    console.log(`Сервер працює: http://localhost:${port}`);
});