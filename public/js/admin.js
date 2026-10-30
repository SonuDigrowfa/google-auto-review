// Admin Panel Logic: Multi-Business Management & Authentication

let currentToken = localStorage.getItem('admin_token') || '';
let businesses = [];
let activeBusiness = null;
let qrInstance = null;
let isCreatingNew = false;

document.addEventListener('DOMContentLoaded', async () => {
    initCategoryChips();
    setupEventListeners();
    await checkAuth();
});

function setupEventListeners() {
    // Login form
    document.getElementById('loginForm').addEventListener('submit', handleLogin);

    // Business form submit (Create or Update)
    document.getElementById('businessForm').addEventListener('submit', handleSaveBusiness);

    // Add new business button
    document.getElementById('btnAddNewBiz').addEventListener('click', prepareAddNewBusiness);

    // Cancel edit button
    document.getElementById('btnCancelEdit').addEventListener('click', () => {
        if (businesses.length > 0) {
            selectBusiness(businesses[0]);
        }
    });

    // Realtime preview inputs
    document.getElementById('bizName').addEventListener('input', (e) => {
        document.getElementById('previewBizName').innerText = e.target.value.trim() || 'Business Name';
    });
    document.getElementById('bizNiche').addEventListener('input', (e) => {
        document.getElementById('previewNiche').innerText = e.target.value.trim() || 'Category';
    });
    document.getElementById('googleLink').addEventListener('input', updateQRPreview);

    // Print standee
    document.getElementById('btnPrint').addEventListener('click', () => {
        window.print();
    });

    // Copy direct customer review link
    document.getElementById('btnCopyLink').addEventListener('click', () => {
        if (!activeBusiness) return;
        const link = `${window.location.origin}/review?id=${activeBusiness.id}`;
        navigator.clipboard.writeText(link);
        showToast('📋 Review Link copied to clipboard!');
    });

    // Test customer page in new tab
    document.getElementById('btnTest').addEventListener('click', () => {
        if (!activeBusiness) return;
        const link = `${window.location.origin}/review?id=${activeBusiness.id}`;
        window.open(link, '_blank');
    });
}

// Category Chips click handler
function initCategoryChips() {
    const chips = document.querySelectorAll('#categoryChips .chip');
    const nicheInput = document.getElementById('bizNiche');

    chips.forEach(chip => {
        chip.addEventListener('click', () => {
            chips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            nicheInput.value = chip.getAttribute('data-niche');
            document.getElementById('previewNiche').innerText = nicheInput.value;
        });
    });
}

// Check authentication status
async function checkAuth() {
    if (!currentToken) {
        showLoginView();
        return;
    }

    try {
        const res = await fetch('/api/auth/status', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.authenticated) {
            showDashboardView();
            await loadBusinesses();
        } else {
            showLoginView();
        }
    } catch (err) {
        console.error('Auth check error:', err);
        showLoginView();
    }
}

// Handle Login
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('loginUser').value.trim();
    const password = document.getElementById('loginPass').value.trim();

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (data.success && data.token) {
            currentToken = data.token;
            localStorage.setItem('admin_token', currentToken);
            showToast('✅ Logged in successfully!');
            showDashboardView();
            await loadBusinesses();
        } else {
            showToast('❌ ' + (data.error || 'Invalid credentials'));
        }
    } catch (err) {
        showToast('❌ Login request failed');
    }
}

// Handle Logout
async function handleLogout() {
    try {
        await fetch('/api/auth/logout', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
    } catch (e) {}

    currentToken = '';
    localStorage.removeItem('admin_token');
    showLoginView();
    showToast('Logged out');
}

function showLoginView() {
    document.getElementById('loginSection').style.display = 'block';
    document.getElementById('dashboardSection').style.display = 'none';
    document.getElementById('headerAuthArea').innerHTML = `
        <span style="font-size: 0.85rem; color: #64748b; font-weight: 600;">🔒 Admin Locked</span>
    `;
}

function showDashboardView() {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('dashboardSection').style.display = 'block';
    document.getElementById('headerAuthArea').innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 0.84rem; color: #334155; font-weight: 600;">👤 Admin Logged In</span>
            <button id="btnLogout" class="btn btn-outline" style="padding: 6px 12px; font-size: 0.8rem;">🚪 Logout</button>
        </div>
    `;
    document.getElementById('btnLogout').addEventListener('click', handleLogout);
}

// Load all saved businesses from backend
async function loadBusinesses() {
    try {
        const res = await fetch('/api/businesses', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.success && data.businesses) {
            businesses = data.businesses;
            renderBusinessList();

            if (businesses.length > 0) {
                // Select first business by default
                selectBusiness(businesses[0]);
            } else {
                prepareAddNewBusiness();
            }
        }
    } catch (err) {
        console.error('Error loading businesses:', err);
        showToast('❌ Could not load saved businesses');
    }
}

// Render the grid of businesses
function renderBusinessList() {
    const grid = document.getElementById('bizListGrid');
    grid.innerHTML = '';

    if (businesses.length === 0) {
        grid.innerHTML = `<p style="grid-column: 1/-1; color: #64748b; font-size: 0.9rem;">No businesses saved yet. Click "Add New Business" to create your first QR code!</p>`;
        return;
    }

    businesses.forEach(biz => {
        const card = document.createElement('div');
        card.className = `biz-card ${activeBusiness && activeBusiness.id === biz.id ? 'active' : ''}`;
        card.innerHTML = `
            <div>
                <div class="biz-card-top">
                    <div class="biz-card-name">${escapeHtml(biz.name)}</div>
                    <span class="chip active" style="font-size: 0.72rem; padding: 2px 8px;">★ 5.0</span>
                </div>
                <div class="biz-card-niche">🏷️ ${escapeHtml(biz.niche)}</div>
            </div>
            <div class="biz-card-actions">
                <button class="btn btn-outline btn-xs" onclick="selectBusinessById('${biz.id}')">
                    👁️ View QR
                </button>
                <button class="btn btn-outline btn-xs" onclick="editBusinessById('${biz.id}')">
                    ✏️ Edit
                </button>
                <button class="btn btn-danger-outline btn-xs" onclick="deleteBusinessById('${biz.id}')">
                    🗑️ Delete
                </button>
            </div>
        `;
        grid.appendChild(card);
    });
}

// Select a business to show in preview and edit form
function selectBusiness(biz) {
    isCreatingNew = false;
    activeBusiness = biz;

    document.getElementById('currentBizId').value = biz.id;
    document.getElementById('bizName').value = biz.name;
    document.getElementById('bizNiche').value = biz.niche;
    document.getElementById('googleLink').value = biz.googleLink;
    document.getElementById('aiModel').value = biz.aiModel || 'meta-llama/llama-3.3-70b-instruct';

    document.getElementById('previewBizName').innerText = biz.name;
    document.getElementById('previewNiche').innerText = biz.niche;

    document.getElementById('formModeIcon').innerText = '✏️';
    document.getElementById('formModeTitle').innerText = 'Edit Business Details';
    document.getElementById('btnSaveBiz').innerHTML = '<span>💾 Save Changes</span>';
    document.getElementById('btnCancelEdit').style.display = 'none';
    document.getElementById('activeBadge').style.display = 'inline-block';

    renderBusinessList();
    updateQRPreview();
}

window.selectBusinessById = function(id) {
    const biz = businesses.find(b => b.id === id);
    if (biz) selectBusiness(biz);
};

window.editBusinessById = function(id) {
    const biz = businesses.find(b => b.id === id);
    if (biz) {
        selectBusiness(biz);
        document.getElementById('businessForm').scrollIntoView({ behavior: 'smooth' });
    }
};

window.deleteBusinessById = async function(id) {
    if (!confirm('Are you sure you want to delete this business QR code?')) {
        return;
    }

    try {
        const res = await fetch(`/api/businesses/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.success) {
            showToast('🗑️ Business deleted');
            await loadBusinesses();
        } else {
            showToast('❌ ' + (data.error || 'Failed to delete'));
        }
    } catch (e) {
        showToast('❌ Error deleting business');
    }
};

// Switch form to "Add New Business" mode
function prepareAddNewBusiness() {
    isCreatingNew = true;
    activeBusiness = null;

    document.getElementById('currentBizId').value = '';
    document.getElementById('bizName').value = '';
    document.getElementById('bizNiche').value = '';
    document.getElementById('googleLink').value = '';

    document.getElementById('previewBizName').innerText = 'New Business';
    document.getElementById('previewNiche').innerText = 'Category';

    document.getElementById('formModeIcon').innerText = '➕';
    document.getElementById('formModeTitle').innerText = 'Add New Business QR Code';
    document.getElementById('btnSaveBiz').innerHTML = '<span>✨ Create Business & QR</span>';
    document.getElementById('btnCancelEdit').style.display = 'inline-block';
    document.getElementById('activeBadge').style.display = 'none';

    renderBusinessList();
    const qrContainer = document.getElementById('qrcode');
    qrContainer.innerHTML = '<p style="color: #94a3b8; font-size: 0.85rem; padding: 40px 0;">Save details to generate QR</p>';
    document.getElementById('businessForm').scrollIntoView({ behavior: 'smooth' });
}

// Handle Form Save (Create or Update)
async function handleSaveBusiness(e) {
    e.preventDefault();

    const name = document.getElementById('bizName').value.trim();
    const niche = document.getElementById('bizNiche').value.trim();
    const googleLink = document.getElementById('googleLink').value.trim();
    const aiModel = document.getElementById('aiModel').value;
    const bizId = document.getElementById('currentBizId').value;

    const payload = { name, niche, googleLink, aiModel };

    try {
        let res;
        if (isCreatingNew || !bizId) {
            // POST Create
            res = await fetch('/api/businesses', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${currentToken}`
                },
                body: JSON.stringify(payload)
            });
        } else {
            // PUT Update
            res = await fetch(`/api/businesses/${bizId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${currentToken}`
                },
                body: JSON.stringify(payload)
            });
        }

        const data = await res.json();
        if (data.success && data.business) {
            showToast('✅ Business saved successfully!');
            await loadBusinesses();
            selectBusiness(data.business);
        } else {
            showToast('❌ ' + (data.error || 'Failed to save business'));
        }
    } catch (err) {
        showToast('❌ Error saving business');
    }
}

// Update the QR code inside the preview card
function updateQRPreview() {
    if (!activeBusiness && !document.getElementById('currentBizId').value) {
        return;
    }

    const bizId = activeBusiness ? activeBusiness.id : document.getElementById('currentBizId').value;
    const reviewUrl = `${window.location.origin}/review?id=${bizId}`;
    const qrContainer = document.getElementById('qrcode');
    qrContainer.innerHTML = '';

    qrInstance = new QRCode(qrContainer, {
        text: reviewUrl,
        width: 170,
        height: 170,
        colorDark: '#1e293b',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.H
    });
}

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.innerText = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3200);
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, function(m) {
        return {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        }[m];
    });
}
