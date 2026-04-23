#!/bin/bash
# Скрипт запуска сайта с HTTPS

cd "$(dirname "$0")"

echo "========================================="
echo "  Запуск Персональных Заметок с HTTPS"
echo "========================================="
echo ""

# Проверяем наличие сертификатов
if [ ! -f "backend/certs/key.pem" ] || [ ! -f "backend/certs/cert.pem" ]; then
    echo "❌ Сертификаты не найдены!"
    echo "Генерация новых сертификатов..."
    mkdir -p backend/certs
    openssl req -x509 -newkey rsa:2048 -keyout backend/certs/key.pem -out backend/certs/cert.pem -days 365 -nodes -subj "/C=KZ/ST=Almaty/L=Almaty/O=NotesApp/CN=localhost"
    echo "✅ Сертификаты созданы!"
fi

# Активируем виртуальное окружение
cd backend
if [ -d ".venv" ]; then
    source .venv/bin/activate
elif [ -d "venv" ]; then
    source venv/bin/activate
fi

echo "✅ Сертификаты найдены"
echo ""
echo "📁 Backend: https://127.0.0.1:8000"
echo "🌐 Frontend: https://127.0.0.1:8000 (раздается из FastAPI)"
echo ""
echo "⚠️  ВНИМАНИЕ: Браузер может показать предупреждение о небезопасном сертификате."
echo "   Это нормально для самоподписанного сертификата. Нажмите 'Дополнительно' → 'Перейти на сайт'"
echo ""
echo "🛑 Для остановки нажмите Ctrl+C"
echo ""

# Запускаем uvicorn с SSL
python -m uvicorn app.main:app \
    --host 0.0.0.0 \
    --port 8000 \
    --ssl-keyfile certs/key.pem \
    --ssl-certfile certs/cert.pem \
    --reload

