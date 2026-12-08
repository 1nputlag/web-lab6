// errors.js — власний клас помилки для ОЧІКУВАНИХ ситуацій (400, 404, 409).
// Маршрут робить throw new HttpError(...), а обробник помилок у main.js
// перетворює її на JSON-відповідь { error, message } з потрібним статусом.
// extends Error — щоб це була справжня помилка: з message і стеком викликів.
export class HttpError extends Error {
    // status  — HTTP-код (400 / 404 / 409);
    // error   — машинний код з enum у openapi.yaml (invalid_url, alias_taken, not_found ...);
    // message — текст для людини.
    constructor(status, error, message) {
        // Передаємо message батьківському класу Error (стане err.message).
        super(message);
        this.status = status;
        this.error = error;
    }
}