import { randomInt } from 'node:crypto';
import { HttpError } from './errors.js';

const ALIAS_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;
const RESERVED = new Set(['api', 'docs', 'health']);
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const CODE_LENGTH = 7;
const MAX_URL_LENGTH = 2048;

export function checkBody(body, allowedFields) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'invalid_body',
            'Тіло запиту має бути JSON-об\'єктом із заголовком Content-Type: application/json');
    }
    for (const field of Object.keys(body)) {
        if (!allowedFields.includes(field)) {
            throw new HttpError(400, 'invalid_body', `Невідоме поле "${field}"`);
        }
    }
}

export function checkUrl(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_URL_LENGTH) {
        throw new HttpError(400, 'invalid_url',
            `Поле url обов'язкове: рядок довжиною до ${MAX_URL_LENGTH} символів`);
    }
    let url;
    try {
        url = new URL(value);
    } catch {
        throw new HttpError(400, 'invalid_url', 'Поле url має бути абсолютною адресою http або https');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new HttpError(400, 'invalid_url', 'Поле url має бути абсолютною адресою http або https');
    }
    return url.href;
}

export function checkAlias(value) {
    if (typeof value !== 'string' || !ALIAS_PATTERN.test(value)) {
        throw new HttpError(400, 'invalid_alias',
            'Alias: 3–32 символи, лише латиниця, цифри, _ і -');
    }
    if (RESERVED.has(value.toLowerCase())) {
        throw new HttpError(400, 'invalid_alias', `Alias "${value}" зарезервований`);
    }
    return value;
}

export function generateCode() {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
        code += ALPHABET[randomInt(ALPHABET.length)];
    }
    return code;
}