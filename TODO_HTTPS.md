# План настройки HTTPS

## Шаги

- [x] 1. Сгенерировать самоподписанный SSL-сертификат (backend/certs/)
- [x] 2. Обновить backend/app/config.py (CORS, cookie_secure)
- [x] 3. Обновить backend/app/main.py (раздача статики)
- [x] 4. Обновить index.html (HTTPS API URL)
- [x] 5. Обновить app.js (HTTPS fallback)
- [x] 6. Создать .env с HTTPS-конфигом
- [x] 7. Создать start_https.sh
- [x] 8. Протестировать запуск
