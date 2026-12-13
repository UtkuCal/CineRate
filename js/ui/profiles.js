// Profil yönetimi: oluşturma, geçiş, düzenleme, silme.
import { STORAGE } from '../constants.js';
import { state } from '../state.js';
import { escapeHtml, safeUrl, generateId, resizeAndCompressImage } from '../utils.js';
import { saveProfiles, loadProfileData, deleteProfileData } from '../store.js';
import { emit } from '../events.js';
import { $ } from './dom.js';
import { showNotification } from './notify.js';
import { openModal, closeModal, confirmAction } from './modal.js';
import { ICONS } from './templates.js';

const avatarHtml = (profile, extraClass = '') => safeUrl(profile.avatar)
    ? `<img class="profile-avatar ${extraClass}" src="${safeUrl(profile.avatar)}" alt="">`
    : `<span class="profile-avatar profile-avatar-empty ${extraClass}" aria-hidden="true">${ICONS.user}</span>`;

export function renderProfiles() {
    // Aktif profil her zaman en üstte
    const sorted = [...state.profiles].sort((a, b) => (b.id === state.activeProfileId) - (a.id === state.activeProfileId));
    $('profilesList').innerHTML = sorted.map(p => {
        const active = p.id === state.activeProfileId;
        return `
        <div class="profile-row">
            ${avatarHtml(p)}
            <span class="profile-name ${active ? 'is-active' : ''}">
                ${escapeHtml(p.name)}
                ${active ? '<span class="active-pill">Aktif</span>' : ''}
            </span>
            <div class="flex gap-1">
                <button class="btn btn-icon" title="Düzenle" aria-label="${escapeHtml(p.name)} profilini düzenle" data-action="edit-profile" data-profile-id="${escapeHtml(p.id)}">${ICONS.edit}</button>
                <button class="btn btn-icon btn-danger" title="Sil" aria-label="${escapeHtml(p.name)} profilini sil" data-action="delete-profile" data-profile-id="${escapeHtml(p.id)}">${ICONS.trash}</button>
                ${active ? '' : `<button class="btn btn-small" data-action="switch-profile" data-profile-id="${escapeHtml(p.id)}">Geçiş Yap</button>`}
            </div>
        </div>`;
    }).join('');

    // Üst menüdeki aktif profil bilgisi
    const active = state.profiles.find(p => p.id === state.activeProfileId);
    if (active) {
        $('currentProfile').textContent = active.name;
        $('activeProfileAvatar').innerHTML = safeUrl(active.avatar)
            ? `<img class="profile-avatar" src="${safeUrl(active.avatar)}" alt="">`
            : '';
    }
}

export function previewAvatar(input, previewId) {
    const preview = $(previewId);
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => { preview.src = e.target.result; preview.style.display = 'block'; };
    reader.readAsDataURL(file);
}

async function readAvatar(inputId) {
    const input = $(inputId);
    const file = input.files && input.files[0];
    if (!file) return null;
    try {
        return await resizeAndCompressImage(file, 200, 200, 0.7);
    } catch {
        showNotification('Uyarı', 'Fotoğraf okunamadı, profil fotoğrafsız kaydedildi.', 'info');
        return null;
    }
}

export async function createProfile() {
    const name = $('newProfileName').value.trim();
    if (!name) { showNotification('Hata', 'Profil adı boş olamaz.', 'error'); return; }
    if (state.profiles.some(p => p.name === name)) { showNotification('Hata', 'Bu isimde bir profil zaten var.', 'error'); return; }

    const avatar = (await readAvatar('profileAvatarInput')) || '';
    const id = generateId();
    state.profiles.push({ id, name, avatar });
    await saveProfiles();
    $('newProfileName').value = '';
    $('profileAvatarInput').value = '';
    $('avatarPreview').style.display = 'none';
    await switchProfile(id, { silent: true });
    showNotification('Başarılı', 'Profil oluşturuldu.', 'success');
}

export async function switchProfile(id, { silent = false } = {}) {
    state.activeProfileId = id;
    localStorage.setItem(STORAGE.ACTIVE_PROFILE, id);
    await loadProfileData();
    state.collectionPage = 1;
    renderProfiles();
    emit('profile:changed');
    if (!silent) {
        const p = state.profiles.find(x => x.id === id);
        showNotification('Değiştirildi', `Aktif profil: ${p ? p.name : ''}`, 'success');
    }
}

export function deleteProfile(id) {
    if (state.profiles.length <= 1) { showNotification('Uyarı', 'Son kalan profil silinemez.', 'error'); return; }
    const profile = state.profiles.find(p => p.id === id);
    if (!profile) return;
    confirmAction(`'${profile.name}' profilini ve tüm verilerini silmek istediğinizden emin misiniz?`, async () => {
        const wasActive = state.activeProfileId === id;
        await deleteProfileData(id);
        state.profiles = state.profiles.filter(p => p.id !== id);
        await saveProfiles();
        if (wasActive) await switchProfile(state.profiles[0].id);
        else renderProfiles();
        showNotification('Başarılı', 'Profil silindi.', 'success');
    });
}

export function openEditProfile(id) {
    const profile = state.profiles.find(p => p.id === id);
    if (!profile) return;
    state.editingProfileId = id;
    $('editProfileName').value = profile.name;
    const preview = $('editAvatarPreview');
    preview.src = safeUrl(profile.avatar) ? profile.avatar : '';
    preview.style.display = safeUrl(profile.avatar) ? 'block' : 'none';
    $('editProfileAvatarInput').value = '';
    openModal('editProfileModal');
}

// Profil adı/fotoğrafı değişir; veriler ID'ye bağlı olduğu için taşınmaz
export async function updateProfile() {
    const profile = state.profiles.find(p => p.id === state.editingProfileId);
    if (!profile) return;
    const name = $('editProfileName').value.trim();
    if (!name) { showNotification('Hata', 'Profil adı boş bırakılamaz.', 'error'); return; }
    if (state.profiles.some(p => p.name === name && p.id !== profile.id)) {
        showNotification('Hata', 'Bu isimde başka bir profil zaten mevcut.', 'error');
        return;
    }
    profile.name = name;
    const avatar = await readAvatar('editProfileAvatarInput');
    if (avatar) profile.avatar = avatar;
    await saveProfiles();
    renderProfiles();
    closeModal('editProfileModal');
    showNotification('Başarılı', 'Profil güncellendi.', 'success');
    state.editingProfileId = null;
}
