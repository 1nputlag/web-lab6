// validation.js — перевірка вхідних даних і генерація коротких кодів.
// Кожна check-функція або ПОВЕРТАЄ перевірене значення, або КИДАЄ HttpError(400),
// тож у маршрутах не потрібні if-и: помилка сама дійде до обробника в main.js.
//
// randomInt — криптографічно стійкий генератор випадкових чисел (на відміну від Math.random).
import { randomInt } from 'node:crypto';
import { HttpError } from './errors.js';

// Правило для alias: ^ і $ — початок і кінець рядка (перевіряється ВЕСЬ рядок, а не його частина),
// [A-Za-z0-9_-] — латиниця, цифри, _ і -,  {3,32} — довжина від 3 до 32 символів.
// Таке саме правило — у CHECK в initdb.sql і в pattern в openapi.yaml.
const ALIAS_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;
// Зарезервовані слова: alias "api", "docs" чи "health" конфліктував би з нашими маршрутами.
// Set — множина, перевірка через has().
const RESERVED = new Set(['api', 'docs', 'health']);
// 62 символи, з яких генерується код.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
// Довжина згенерованого коду: 62^7 ≈ 3,5 трлн варіантів, тому збіги майже неможливі.
const CODE_LENGTH = 7;
// Максимальна довжина адреси: практична межа для URL і захист від сміття в базі.
const MAX_URL_LENGTH = 2048;

// Перевіряє, що тіло — JSON-об'єкт і в ньому немає зайвих полів.
// allowedFields: для POST ['url', 'alias'], для PATCH ['url'].
export function checkBody(body, allowedFields) {
    // !body — тіла немає (наприклад, не було Content-Type: application/json → req.body = undefined).
    // Масив [] теж має typeof 'object', тому для нього окрема перевірка Array.isArray.
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'invalid_body',
            'Тіло запиту має бути JSON-об\'єктом із заголовком Content-Type: application/json');
    }
    // Відповідає additionalProperties: false в openapi.yaml: невідоме поле → 400.
    for (const field of Object.keys(body)) {
        if (!allowedFields.includes(field)) {
            throw new HttpError(400, 'invalid_body', `Невідоме поле "${field}"`);
        }
    }
}

// Перевіряє цільову адресу і повертає її в нормалізованому вигляді.
export function checkUrl(value) {
    // Має бути непорожнім рядком довжиною до 2048 символів.
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_URL_LENGTH) {
        throw new HttpError(400, 'invalid_url',
            `Поле url обов'язкове: рядок довжиною до ${MAX_URL_LENGTH} символів`);
    }
    // new URL() — стандартний парсер адрес (той самий, що в браузері).
    // Некоректна або відносна адреса ("hello", "/path") → виняток → 400 invalid_url.
    let url;
    try {
        url = new URL(value);
    } catch {
        throw new HttpError(400, 'invalid_url', 'Поле url має бути абсолютною адресою http або https');
    }
    // Білий список схем: лише http і https.
    // Відсікає javascript: (XSS), data: (фішингова сторінка в самій адресі), ftp:, file: тощо.
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new HttpError(400, 'invalid_url', 'Поле url має бути абсолютною адресою http або https');
    }
    // url.href — нормалізована адреса, напр. 'https://nodejs.org' → 'https://nodejs.org/'.
    return url.href;
}

// Перевіряє alias, запропонований клієнтом, і повертає його.
export function checkAlias(value) {
    if (typeof value !== 'string' || !ALIAS_PATTERN.test(value)) {
        throw new HttpError(400, 'invalid_alias',
            'Alias: 3–32 символи, лише латиниця, цифри, _ і -');
    }
    // toLowerCase — щоб заборону не можна було обійти через "API" чи "Docs".
    if (RESERVED.has(value.toLowerCase())) {
        throw new HttpError(400, 'invalid_alias', `Alias "${value}" зарезервований`);
    }
    return value;
}

// Генерує випадковий код з CODE_LENGTH символів.
// Унікальність тут НЕ перевіряється — її гарантує база (PRIMARY KEY), див. повтор у routes/links.js.
export function generateCode() {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
        // randomInt(62) — випадкове ціле від 0 до 61, тобто індекс символу в ALPHABET.
        code += ALPHABET[randomInt(ALPHABET.length)];
    }
    return code;
}