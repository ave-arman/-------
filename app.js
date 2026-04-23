class NotesApp {
    constructor() {
        this.currentUser = null;
        this.notes = [];
        this.tags = [];
        this.currentFilter = 'all';
        this.currentColorFilter = '';
        this.currentSearchQuery = '';
        this.currentNote = null;
        this.editingNoteId = null;
        this.editingTagId = null;
        this.init();
    }

    apiBase() {
        const b = window.API_BASE_URL || 'https://127.0.0.1:8000';
        return b.replace(/\/$/, '');
    }

    async apiJson(method, path, body, skipAuth, options) {
        const silent401 = options && options.silent401;
        const opts = { method, headers: {}, credentials: 'include' };
        const legacyToken = localStorage.getItem('access_token');
        if (!skipAuth && legacyToken) opts.headers['Authorization'] = 'Bearer ' + legacyToken;
        if (body !== undefined && body !== null && method !== 'GET' && method !== 'DELETE') {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(body);
        }
        const res = await fetch(this.apiBase() + path, opts);
        if (res.status === 401) {
            if (!skipAuth) {
                if (!silent401) {
                    localStorage.removeItem('access_token');
                    localStorage.removeItem('currentUser');
                    this.currentUser = null;
                    this.notes = [];
                    this.tags = [];
                    this.showAuthModal();
                }
                throw new Error(silent401 ? 'UNAUTHORIZED' : 'Сессия истекла. Войдите снова.');
            }
        }
        if (res.status === 204) return null;
        const text = await res.text();
        let data = null;
        if (text) {
            try {
                data = JSON.parse(text);
            } catch {
                data = { detail: text };
            }
        }
        if (!res.ok) {
            const d = data && data.detail;
            let msg = 'Ошибка запроса';
            if (typeof d === 'string') msg = d;
            else if (Array.isArray(d)) msg = d.map((x) => x.msg || JSON.stringify(x)).join(', ');
            else if (d) msg = JSON.stringify(d);
            throw new Error(msg);
        }
        return data;
    }

    mapUser(u) {
        return {
            id: u.id,
            name: u.name,
            email: u.email,
            birthdate: u.birthdate || null,
            avatar_url: u.avatar_url || null,
        };
    }

    mapNoteFromApi(n) {
        return {
            id: n.id,
            userId: n.user_id,
            title: n.title,
            content: n.content || '',
            color: n.color || '',
            tags: n.tag_ids || [],
            isPinned: !!n.is_pinned,
            isArchived: !!n.is_archived,
            isDeleted: !!n.is_deleted,
            deletedAt: n.deleted_at,
            createdAt: n.created_at,
            updatedAt: n.updated_at,
        };
    }

    mapTagFromApi(t) {
        return {
            id: t.id,
            userId: t.user_id,
            name: t.name,
            color: t.color,
            createdAt: t.created_at,
        };
    }

    // === Тема ===
    initTheme() {
        const saved = localStorage.getItem('app_theme');
        this.applyTheme(saved || 'light');
    }

    applyTheme(theme) {
        const html = document.documentElement;
        if (theme === 'dark') {
            html.classList.add('dark');
        } else {
            html.classList.remove('dark');
        }
        localStorage.setItem('app_theme', theme);
        document.querySelectorAll('.theme-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.theme === theme);
        });
    }

    setTheme(theme) {
        this.applyTheme(theme);
    }

    // === Аватар ===
    renderAvatarPreview(url) {
        const preview = document.getElementById('avatar-preview');
        if (url) {
            preview.innerHTML = `<img src="${this.escapeHtml(url)}" alt="Аватар">`;
        } else {
            preview.innerHTML = `<i class="fas fa-user-circle"></i>`;
        }
    }

    updateHeaderAvatar() {
        const btn = document.getElementById('user-menu-btn');
        if (!btn || !this.currentUser) return;
        const oldIcon = btn.querySelector('i.fa-user-circle');
        if (!oldIcon) return;
        if (this.currentUser.avatar_url) {
            const img = document.createElement('img');
            img.src = this.currentUser.avatar_url;
            img.style.cssText = 'width:24px;height:24px;border-radius:50%;object-fit:cover;';
            img.alt = 'avatar';
            oldIcon.replaceWith(img);
        }
    }

    handleAvatarChange(file) {
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
            this.showNotification('Файл слишком большой (макс. 2 МБ)', 'error');
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            this.currentUser.avatar_url = dataUrl;
            this.renderAvatarPreview(dataUrl);
        };
        reader.readAsDataURL(file);
    }

    saveSessionSnapshot() {
        try {
            if (this.currentUser) {
                localStorage.setItem('currentUser', JSON.stringify(this.currentUser));
            }
        } catch (e) {
            console.error('Save session error:', e);
        }
    }

    async refreshNotesAndTags() {
        const [notes, tags] = await Promise.all([
            this.apiJson('GET', '/notes'),
            this.apiJson('GET', '/tags'),
        ]);
        this.notes = (notes || []).map((n) => this.mapNoteFromApi(n));
        this.tags = (tags || []).map((t) => this.mapTagFromApi(t));
    }

    async tryRestoreSession() {
        try {
            const me = await this.apiJson('GET', '/users/me', null, false, { silent401: true });
            this.currentUser = this.mapUser(me);
            this.saveSessionSnapshot();
            document.getElementById('user-name').textContent = this.currentUser.name;
            this.updateHeaderAvatar();
            await this.refreshNotesAndTags();
            this.hideAuthModal();
            this.filterAndRenderNotes();
            this.renderTagsList();
        } catch (e) {
            localStorage.removeItem('currentUser');
            this.notes = [];
            this.tags = [];
            this.showAuthModal();
        }
    }

    init() {
        this.initTheme();
        this.bindEvents();
        this.tryRestoreSession();
        setTimeout(() => this.hideLoading(), 800);
    }

    bindEvents() {
        document.getElementById('show-register').onclick = (e) => { e.preventDefault(); this.showRegisterForm(); };
        document.getElementById('show-login').onclick = (e) => { e.preventDefault(); this.showLoginForm(); };
        document.getElementById('login-form').onsubmit = (e) => { e.preventDefault(); this.handleLogin(); };
        document.getElementById('register-form').onsubmit = (e) => { e.preventDefault(); this.handleRegister(); };
        document.getElementById('new-note-btn').onclick = () => this.showNoteModal();
        document.getElementById('empty-new-note-btn').onclick = () => this.showNoteModal();
        document.getElementById('logout-btn').onclick = (e) => { e.preventDefault(); this.handleLogout(); };
        document.getElementById('search-input').oninput = (e) => { this.currentSearchQuery = e.target.value; this.filterAndRenderNotes(); };
        document.getElementById('close-note-modal').onclick = () => this.hideNoteModal();
        document.getElementById('close-tag-modal').onclick = () => this.hideTagModal();
        document.getElementById('cancel-note-btn').onclick = () => this.hideNoteModal();
        document.getElementById('cancel-tag-btn').onclick = () => this.hideTagModal();
        document.getElementById('profile-btn').onclick = (e) => { e.preventDefault(); this.showProfileModal(); };
        document.getElementById('close-profile-modal').onclick = () => this.hideProfileModal();
        document.getElementById('cancel-profile-btn').onclick = () => this.hideProfileModal();
        document.getElementById('profile-form').onsubmit = (e) => { e.preventDefault(); this.handleProfileUpdate(); };
        document.getElementById('avatar-input').onchange = (e) => this.handleAvatarChange(e.target.files[0]);
        document.getElementById('settings-btn').onclick = (e) => { e.preventDefault(); this.showSettingsModal(); };
        document.getElementById('close-settings-modal').onclick = () => this.hideSettingsModal();
        document.getElementById('cancel-settings-btn').onclick = () => this.hideSettingsModal();
        document.querySelectorAll('.theme-btn').forEach(btn => btn.onclick = () => this.setTheme(btn.dataset.theme));
        document.getElementById('calendar-date').onchange = (e) => {
            const display = document.getElementById('calendar-display');
            if (e.target.value) {
                display.textContent = new Date(e.target.value).toLocaleDateString('ru-RU');
            } else {
                display.textContent = 'Выберите дату';
            }
            this.renderCalendar(e.target.value);
        };
        document.getElementById('note-form').onsubmit = (e) => { e.preventDefault(); this.handleNoteSubmit(); };
        document.getElementById('tag-form').onsubmit = (e) => { e.preventDefault(); this.handleTagSubmit(); };
        document.getElementById('new-tag-btn').onclick = () => { this.editingTagId = null; this.showTagModal(); };
        document.querySelectorAll('.color-filter').forEach(btn => btn.onclick = () => { document.querySelectorAll('.color-filter').forEach(b => b.classList.remove('active')); btn.classList.add('active'); this.currentColorFilter = btn.dataset.color; this.filterAndRenderNotes(); });
        document.querySelectorAll('.filter-item').forEach(btn => btn.onclick = () => { document.querySelectorAll('.filter-item').forEach(b => b.classList.remove('active')); btn.classList.add('active'); this.currentFilter = btn.dataset.filter; this.filterAndRenderNotes(); });
        document.querySelectorAll('.color-option').forEach(btn => btn.onclick = () => { document.querySelectorAll('.color-option').forEach(b => b.classList.remove('active')); btn.classList.add('active'); });
        document.getElementById('user-menu-btn').onclick = () => document.getElementById('user-dropdown').classList.toggle('show');
        document.querySelectorAll('.modal').forEach(modal => modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); });
        document.onkeydown = (e) => { if (e.key === 'Escape') document.querySelectorAll('.modal').forEach(modal => modal.classList.remove('show')); };
    }

    hideLoading() {
        document.getElementById('loading').style.display = 'none';
    }

    showAuthModal() {
        document.getElementById('auth-modal').style.display = 'flex';
    }

    hideAuthModal() {
        document.getElementById('auth-modal').style.display = 'none';
        document.getElementById('app').style.display = 'flex';
    }

    showLoginForm() {
        document.getElementById('login-form').style.display = 'block';
        document.getElementById('register-form').style.display = 'none';
    }

    showRegisterForm() {
        document.getElementById('login-form').style.display = 'none';
        document.getElementById('register-form').style.display = 'block';
    }

    async handleLogin() {
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        try {
            const data = await this.apiJson('POST', '/auth/login', { email, password }, true);
            localStorage.removeItem('access_token');
            this.currentUser = this.mapUser(data.user);
            this.saveSessionSnapshot();
            document.getElementById('user-name').textContent = this.currentUser.name;
            this.updateHeaderAvatar();
            await this.refreshNotesAndTags();
            this.hideAuthModal();
            this.showNotification('Добро пожаловать!', 'success');
            this.filterAndRenderNotes();
            this.renderTagsList();
        } catch (err) {
            this.showNotification(err.message || 'Ошибка входа', 'error');
        }
    }

    async handleRegister() {
        const name = document.getElementById('register-name').value;
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        try {
            const data = await this.apiJson('POST', '/auth/register', { name, email, password }, true);
            localStorage.removeItem('access_token');
            this.currentUser = this.mapUser(data.user);
            this.saveSessionSnapshot();
            document.getElementById('user-name').textContent = this.currentUser.name;
            this.updateHeaderAvatar();
            await this.refreshNotesAndTags();
            this.hideAuthModal();
            this.showNotification('Регистрация успешна!', 'success');
            this.filterAndRenderNotes();
            this.renderTagsList();
        } catch (err) {
            this.showNotification(err.message || 'Ошибка регистрации', 'error');
        }
    }

    async handleLogout() {
        try {
            await this.apiJson('POST', '/auth/logout', null, false, { silent401: true });
        } catch (_) {}
        this.currentUser = null;
        this.notes = [];
        this.tags = [];
        localStorage.removeItem('access_token');
        localStorage.removeItem('currentUser');
        document.getElementById('user-dropdown').classList.remove('show');
        this.showAuthModal();
        this.showLoginForm();
        this.showNotification('Выход выполнен', 'info');
    }

    showNoteModal(noteId = null) {
        const modal = document.getElementById('note-modal');
        const title = document.getElementById('note-modal-title');
        this.editingNoteId = noteId;
        if (noteId) {
            title.textContent = 'Редактировать';
            const note = this.notes.find(n => n.id == noteId);
            if (note) {
                document.getElementById('note-title').value = note.title;
                document.getElementById('note-content').value = note.content;
                document.querySelectorAll('.color-option').forEach(option => {
                    option.classList.toggle('active', option.dataset.color === (note.color || ''));
                });
                this.renderSelectedTags(note.tags || []);
            }
        } else {
            title.textContent = 'Новая заметка';
            document.getElementById('note-form').reset();
            this.renderSelectedTags([]);
            document.querySelectorAll('.color-option').forEach(option => {
                option.classList.remove('active');
                if (option.dataset.color === '#2196F3') option.classList.add('active');
            });
        }
        modal.classList.add('show');
        document.getElementById('note-title').focus();
    }

    hideNoteModal() {
        document.getElementById('note-modal').classList.remove('show');
    }

    async handleNoteSubmit() {
        const title = document.getElementById('note-title').value.trim();
        if (!title) return this.showNotification('Заголовок обязателен', 'error');
        const content = document.getElementById('note-content').value.trim();
        const color = document.querySelector('#note-modal .color-option.active')?.dataset.color || '#2196F3';
        const tagIds = Array.from(document.querySelectorAll('.selected-tag')).map(tag => Number(tag.dataset.tagId));
        try {
            if (this.editingNoteId) {
                const updated = await this.apiJson('PATCH', `/notes/${this.editingNoteId}`, {
                    title,
                    content,
                    color,
                    tag_ids: tagIds,
                });
                const mapped = this.mapNoteFromApi(updated);
                const idx = this.notes.findIndex(n => n.id == this.editingNoteId);
                if (idx > -1) this.notes[idx] = mapped;
                this.showNotification('Обновлено', 'success');
            } else {
                const created = await this.apiJson('POST', '/notes', {
                    title,
                    content,
                    color,
                    tag_ids: tagIds,
                });
                this.notes.unshift(this.mapNoteFromApi(created));
                this.showNotification('Создана', 'success');
            }
            this.hideNoteModal();
            this.filterAndRenderNotes();
            this.renderTagsList();
        } catch (err) {
            this.showNotification(err.message || 'Ошибка сохранения', 'error');
        }
    }

    showTagModal() {
        document.getElementById('tag-modal').classList.add('show');
        document.getElementById('tag-name').focus();
    }

    hideTagModal() {
        document.getElementById('tag-modal').classList.remove('show');
        document.getElementById('tag-form').reset();
        this.editingTagId = null;
    }

    async handleTagSubmit() {
        const name = document.getElementById('tag-name').value.trim();
        if (!name) return this.showNotification('Название тега обязательно', 'error');
        const color = document.querySelector('#tag-modal .color-option.active').dataset.color;
        const dup = this.tags.some(tag =>
            tag.name.toLowerCase() === name.toLowerCase() && tag.id != this.editingTagId
        );
        if (dup) return this.showNotification('Тег существует', 'error');
        try {
            if (this.editingTagId) {
                const updated = await this.apiJson('PATCH', `/tags/${this.editingTagId}`, { name, color });
                const mapped = this.mapTagFromApi(updated);
                const idx = this.tags.findIndex(t => t.id == this.editingTagId);
                if (idx > -1) this.tags[idx] = mapped;
                this.showNotification('Тег обновлен', 'success');
            } else {
                const created = await this.apiJson('POST', '/tags', { name, color });
                this.tags.push(this.mapTagFromApi(created));
                this.showNotification('Тег создан', 'success');
            }
            this.editingTagId = null;
            this.hideTagModal();
            this.renderTagsList();
        } catch (err) {
            this.showNotification(err.message || 'Ошибка тега', 'error');
        }
    }

    showProfileModal() {
        if (!this.currentUser) return;
        document.getElementById('profile-name').value = this.currentUser.name || '';
        document.getElementById('profile-birthdate').value = this.currentUser.birthdate || '';
        this.renderAvatarPreview(this.currentUser.avatar_url);
        document.getElementById('profile-modal').classList.add('show');
    }

    hideProfileModal() {
        document.getElementById('profile-modal').classList.remove('show');
    }

    async handleProfileUpdate() {
        const name = document.getElementById('profile-name').value.trim();
        if (!name) return this.showNotification('Имя обязательно', 'error');
        const birthdateRaw = document.getElementById('profile-birthdate').value;
        try {
            const me = await this.apiJson('PATCH', '/users/me', {
                name,
                birthdate: birthdateRaw ? birthdateRaw : null,
                avatar_url: this.currentUser.avatar_url || null,
            });
            this.currentUser = this.mapUser(me);
            this.saveSessionSnapshot();
            document.getElementById('user-name').textContent = name;
            this.updateHeaderAvatar();
            this.hideProfileModal();
            this.showNotification('Профиль сохранен', 'success');
        } catch (err) {
            this.showNotification(err.message || 'Ошибка профиля', 'error');
        }
    }

    showSettingsModal() {
        document.getElementById('settings-modal').classList.add('show');
    }

    hideSettingsModal() {
        document.getElementById('settings-modal').classList.remove('show');
    }

    renderCalendar(dateStr) {
        if (!dateStr || !this.currentUser) {
            document.getElementById('calendar-notes').innerHTML = '';
            return;
        }
        const selectedDate = new Date(dateStr + 'T00:00:00');
        const nextDate = new Date(selectedDate);
        nextDate.setDate(nextDate.getDate() + 1);
        const dayNotes = this.notes.filter(note => {
            if (note.userId != this.currentUser.id || note.isDeleted || note.isArchived) return false;
            const noteDate = new Date(note.createdAt);
            return noteDate >= selectedDate && noteDate < nextDate;
        });
        const container = document.getElementById('calendar-notes');
        if (dayNotes.length === 0) {
            container.innerHTML = '<div style="padding:10px;color:gray;">Нет заметок</div>';
            return;
        }
        container.innerHTML = dayNotes.map(note => {
            const timeStr = new Date(note.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            const day = note.createdAt.split('T')[0];
            return `<div onclick="notesApp.filterByDate('${day}')" style="padding:8px;cursor:pointer;border-bottom:1px solid #eee;">
                <span style="color:#666;font-size:12px;">${timeStr}</span> <span>${this.escapeHtml(note.title)}</span>
            </div>`;
        }).join('');
        this.showNotification(`Заметки за ${new Date(dateStr).toLocaleDateString('ru-RU')}`, 'info');
    }

    filterByDate(dateStr) {
        this.currentSearchQuery = '';
        document.getElementById('search-input').value = '';
        this.filterAndRenderNotes();
    }

    filterAndRenderNotes() {
        if (!this.currentUser) return;
        let filteredNotes = this.notes.filter(note => {
            if (note.userId != this.currentUser.id || note.isDeleted) return false;
            switch (this.currentFilter) {
                case 'saved': return !note.isArchived && !note.isDeleted;
                case 'pinned': return note.isPinned;
                case 'archived': return note.isArchived;
                default: return !note.isArchived;
            }
        });
        if (this.currentColorFilter) filteredNotes = filteredNotes.filter(note => (note.color || '') === this.currentColorFilter);
        const activeTags = document.querySelectorAll('.tag-item.active');
        if (activeTags.length > 0) {
            const tagIds = Array.from(activeTags).map(tag => tag.dataset.tagId);
            filteredNotes = filteredNotes.filter(note =>
                note.tags && note.tags.some(tid => tagIds.some(t => t == tid))
            );
        }
        if (this.currentSearchQuery) {
            const query = this.currentSearchQuery.toLowerCase();
            filteredNotes = filteredNotes.filter(note =>
                note.title.toLowerCase().includes(query) || note.content.toLowerCase().includes(query)
            );
        }
        this.renderNotesGrid(filteredNotes);
    }

    renderNotesGrid(notes) {
        const grid = document.getElementById('notes-grid');
        const empty = document.getElementById('empty-state');
        const isArchiveView = this.currentFilter === 'archived';
        if (notes.length === 0) {
            grid.style.display = 'none';
            empty.style.display = 'block';
            const emptyTitle = empty.querySelector('h3');
            const emptyText = empty.querySelector('p');
            if (isArchiveView) {
                if (emptyTitle) emptyTitle.textContent = 'Архив пуст';
                if (emptyText) emptyText.textContent = 'Архивированные заметки будут отображаться здесь';
            } else {
                if (emptyTitle) emptyTitle.textContent = 'Нет заметок';
                if (emptyText) emptyText.textContent = 'Создайте свою первую заметку, чтобы начать организовывать информацию';
            }
            return;
        }
        grid.style.display = 'grid';
        empty.style.display = 'none';
        grid.innerHTML = notes.map(note => {
            const tags = note.tags ? this.tags.filter(tag => note.tags.some(tid => tid == tag.id)) : [];
            const date = new Date(note.updatedAt).toLocaleString('ru-RU', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            const nid = String(note.id);
            const archiveBtn = isArchiveView
                ? `<button type="button" class="btn-icon" onclick="event.stopPropagation();notesApp.toggleArchive('${nid}')" title="Восстановить из архива"><i class="fas fa-archive" style="color:var(--secondary-color)"></i></button>`
                : `<button type="button" class="btn-icon" onclick="event.stopPropagation();notesApp.toggleArchive('${nid}')" title="В архив"><i class="fas fa-archive"></i></button>`;
            return `
                <div class="note-card ${note.isPinned ? 'is-pinned' : ''}" data-note-id="${nid}">
                    <div class="note-header">
                        <h3 class="note-title">${this.escapeHtml(note.title)}</h3>
                        <div class="note-actions">
                            ${!isArchiveView ? `<button type="button" class="btn-icon" onclick="event.stopPropagation();notesApp.togglePin('${nid}')" title="${note.isPinned ? 'Открепить' : 'Закрепить'}"><i class="fas fa-thumbtack ${note.isPinned ? 'pinned' : ''}"></i></button>` : ''}
                            ${!isArchiveView ? `<button type="button" class="btn-icon" onclick="event.stopPropagation();notesApp.showNoteModal('${nid}')" title="Редактировать"><i class="fas fa-edit"></i></button>` : ''}
                            ${archiveBtn}
                            <button type="button" class="btn-icon" onclick="event.stopPropagation();notesApp.deleteNote('${nid}')" title="Удалить"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>
                    <div class="note-content">${this.escapeHtml(note.content)}</div>
                    <div class="note-footer">
                        <div class="note-tags">${tags.map(tag => `<span class="note-tag"><span class="tag-dot" style="background-color: ${tag.color}"></span>${this.escapeHtml(tag.name)}</span>`).join('')}</div>
                        <span class="note-date">${date}</span>
                    </div>
                </div>
            `;
        }).join('');
        document.querySelectorAll('.note-card').forEach(card => card.onclick = (e) => {
            if (!e.target.closest('.note-actions')) this.showNoteModal(card.dataset.noteId);
        });
    }

    renderTagsList() {
        const container = document.getElementById('tags-list');
        if (!this.currentUser) {
            container.innerHTML = '';
            return;
        }
        const userTags = this.tags.filter(tag => tag.userId == this.currentUser.id);
        container.innerHTML = userTags.map(tag => {
            const count = this.notes.filter(n => n.userId == this.currentUser.id && n.tags?.some(tid => tid == tag.id) && !n.isDeleted).length;
            const tid = String(tag.id);
            return `<div class="tag-item" data-tag-id="${tid}">
                <div class="tag-info">
                    <div class="tag-color" style="background-color: ${tag.color}"></div>
                    <span class="tag-name">${this.escapeHtml(tag.name)}</span>
                    <span class="tag-count">(${count})</span>
                </div>
                <div class="tag-actions">
                    <button type="button" class="btn-icon" onclick="event.stopPropagation();notesApp.editTag('${tid}')" title="Редактировать"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn-icon" onclick="event.stopPropagation();notesApp.deleteTag('${tid}')" title="Удалить"><i class="fas fa-trash"></i></button>
                </div>
            </div>`;
        }).join('');
        document.querySelectorAll('.tag-item').forEach(item => item.onclick = () => { item.classList.toggle('active'); this.filterAndRenderNotes(); });
    }

    renderSelectedTags(tagIds) {
        const container = document.getElementById('selected-tags');
        container.innerHTML = '';
        (tagIds || []).forEach(id => {
            const tag = this.tags.find(t => t.id == id);
            if (tag) {
                const span = document.createElement('span');
                span.className = 'selected-tag';
                span.dataset.tagId = String(tag.id);
                const tid = String(tag.id);
                span.innerHTML = `<span class="tag-dot" style="background-color: ${tag.color}"></span>${this.escapeHtml(tag.name)}<button type="button" class="remove-tag" onclick="event.preventDefault();notesApp.removeTagFromSelection('${tid}')">×</button>`;
                container.appendChild(span);
            }
        });
    }

    async togglePin(id) {
        const note = this.notes.find(n => n.id == id);
        if (!note || note.userId != this.currentUser.id) return;
        try {
            const updated = await this.apiJson('PATCH', `/notes/${note.id}`, { is_pinned: !note.isPinned });
            const mapped = this.mapNoteFromApi(updated);
            const idx = this.notes.findIndex(n => n.id == note.id);
            if (idx > -1) this.notes[idx] = mapped;
            this.filterAndRenderNotes();
            this.showNotification(mapped.isPinned ? 'Закреплено' : 'Откреплено', 'success');
        } catch (err) {
            this.showNotification(err.message || 'Ошибка', 'error');
        }
    }

    async toggleArchive(id) {
        const note = this.notes.find(n => n.id == id);
        if (!note || note.userId != this.currentUser.id) return;
        const willArchive = !note.isArchived;
        try {
            const updated = await this.apiJson('PATCH', `/notes/${note.id}`, { is_archived: willArchive });
            const mapped = this.mapNoteFromApi(updated);
            const idx = this.notes.findIndex(n => n.id == note.id);
            if (idx > -1) this.notes[idx] = mapped;
            this.filterAndRenderNotes();
            this.showNotification(willArchive ? 'Заметка архивирована' : 'Заметка восстановлена из архива', 'success');
        } catch (err) {
            this.showNotification(err.message || 'Ошибка', 'error');
        }
    }

    async deleteNote(id) {
        if (!confirm('Удалить?')) return;
        const note = this.notes.find(n => n.id == id);
        if (!note) return;
        try {
            await this.apiJson('DELETE', `/notes/${note.id}`);
            const mapped = { ...note, isDeleted: true, deletedAt: new Date().toISOString() };
            const idx = this.notes.findIndex(n => n.id == note.id);
            if (idx > -1) this.notes[idx] = mapped;
            this.filterAndRenderNotes();
            this.renderTagsList();
            this.showNotification('Удалено', 'success');
        } catch (err) {
            this.showNotification(err.message || 'Ошибка удаления', 'error');
        }
    }

    editTag(id) {
        const tag = this.tags.find(t => t.id == id);
        if (tag) {
            document.getElementById('tag-name').value = tag.name;
            document.querySelectorAll('#tag-modal .color-option').forEach(opt => opt.classList.toggle('active', opt.dataset.color === tag.color));
            this.editingTagId = tag.id;
            document.getElementById('tag-modal').classList.add('show');
        }
    }

    async deleteTag(id) {
        if (!confirm('Удалить тег?')) return;
        try {
            await this.apiJson('DELETE', `/tags/${id}`);
            this.tags = this.tags.filter(t => t.id != id);
            this.notes.forEach(n => {
                if (n.tags) n.tags = n.tags.filter(tid => tid != id);
            });
            this.renderTagsList();
            this.filterAndRenderNotes();
            this.showNotification('Тег удален', 'success');
        } catch (err) {
            this.showNotification(err.message || 'Ошибка', 'error');
        }
    }

    removeTagFromSelection(id) {
        const tags = Array.from(document.querySelectorAll('.selected-tag')).map(t => t.dataset.tagId).filter(t => t != id);
        this.renderSelectedTags(tags);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showNotification(msg, type = 'info') {
        const cont = document.getElementById('notifications');
        const notif = document.createElement('div');
        notif.className = `notification ${type}`;
        notif.innerHTML = `<div class="notification-header"><h4>${type === 'error' ? 'Ошибка' : type === 'success' ? 'Успех' : 'Инфо'}</h4><button type="button" onclick="this.parentElement.parentElement.remove()">×</button></div><div class="notification-message">${this.escapeHtml(String(msg))}</div>`;
        cont.appendChild(notif);
        setTimeout(() => notif.remove(), 5000);
    }
}

document.addEventListener('DOMContentLoaded', () => { window.notesApp = new NotesApp(); });
