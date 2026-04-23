TODO: реализация новых функций notes-app (на основе плана)

Шаги реализации (выполнять последовательно):

1. Создан TODO.md (текущий)

2. Обновить index.html

- Добавить filter-item data-filter="saved"
- Добавить sidebar-section «Календарь» с полями calendar-date и calendar-notes
- Добавить profile-modal с формой (имя, дата рождения, кнопки)

3. Обновить app.js

- Добавить birthdate в модели, загрузку и сохранение
- Добавить showProfileModal(), handleProfileUpdate()
- Добавить renderCalendar(), привязку calendar-date
- Расширить filterAndRenderNotes() для режима saved
- Улучшить renderNotesGrid() для даты и времени
- Привязать profile-btn, фильтр saved

4. Обновить styles.css

- Стили для календаря и профиля
- Улучшить .note-date для времени

5. Тестирование

- Запустить index.html
- Проверить: вкладку saved, календарь, редактирование профиля (имя и дата рождения)

6. Завершить: все функции реализованы

Прогресс: 6 из 6
