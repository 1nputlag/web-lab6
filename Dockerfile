# syntax=docker/dockerfile:1

# Dockerfile — рецепт збирання образу нашого сервера (створено командою docker init).
# Кожна інструкція — окремий шар образу; Docker кешує шари і перезбирає лише змінені.

# Версія Node.js (ARG — змінна, яку можна змінити при збиранні).
ARG NODE_VERSION=26.10.0

# Базовий образ: Node.js на Alpine Linux (дуже маленький дистрибутив).
FROM node:${NODE_VERSION}-alpine

# Режим production: Express працює швидше і не показує подробиць помилок.
ENV NODE_ENV production

# Робоча папка всередині контейнера: далі всі команди і COPY — відносно неї.
WORKDIR /usr/src/app

# Залежності встановлюються ОКРЕМИМ кроком, ДО копіювання коду: якщо змінився лише код,
# а package.json — ні, Docker візьме цей шар із кешу і не ставитиме пакети знову.
# --mount=type=bind  — package.json і package-lock.json доступні лише під час цієї команди;
# --mount=type=cache — кеш npm зберігається між збираннями.
# npm ci — точне встановлення за package-lock.json; --omit=dev — без пакетів для розробки.
RUN --mount=type=bind,source=package.json,target=package.json \
    --mount=type=bind,source=package-lock.json,target=package-lock.json \
    --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev

# Застосунок запускається не від root, а від звичайного користувача node — це безпечніше.
USER node

# Копіюємо решту файлів проєкту (крім перелічених у .dockerignore, зокрема .env і node_modules).
COPY . .

# Документує, що застосунок слухає порт 8080 (на Mac його відкриває ports у compose.yaml).
EXPOSE 8080

# Команда, яка виконується при старті контейнера.
CMD node main.js
