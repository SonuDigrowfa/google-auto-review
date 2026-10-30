// Admin Panel Logic: Multi-Business Management & Authentication

let currentToken = localStorage.getItem('admin_token') || '';
let businesses = [];
let activeBusiness = null;
let qrInstance = null;
let isCreatingNew = false;
let currentSubscription = null;

document.addEventListener('DOMContentLoaded', async () => {
    initCategoryChips();
    setupEventListeners();
    await checkAuth();
});

function setupEventListeners() {
    // Auth Tab switching (Login vs Register)
    const tabLogin = document.getElementById('tabLogin');
    const tabRegister = document.getElementById('tabRegister');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    if (tabLogin && tabRegister) {
        tabLogin.addEventListener('click', () => {
            tabLogin.classList.add('active');
            tabLogin.style.color = 'var(--primary)';
            tabLogin.style.borderBottom = '3px solid var(--primary)';
            tabRegister.classList.remove('active');
            tabRegister.style.color = '#64748b';
            tabRegister.style.borderBottom = '3px solid transparent';
            loginForm.style.display = 'block';
            registerForm.style.display = 'none';
        });

        tabRegister.addEventListener('click', () => {
            tabRegister.classList.add('active');
            tabRegister.style.color = 'var(--primary)';
            tabRegister.style.borderBottom = '3px solid var(--primary)';
            tabLogin.classList.remove('active');
            tabLogin.style.color = '#64748b';
            tabLogin.style.borderBottom = '3px solid transparent';
            registerForm.style.display = 'block';
            loginForm.style.display = 'none';
        });
    }

    // Login form
    if (loginForm) loginForm.addEventListener('submit', handleLogin);

    // Register form (1-Month Free)
    if (registerForm) registerForm.addEventListener('submit', handleRegister);

    // Renewal Modal Controls
    const btnRenewPlan = document.getElementById('btnRenewPlan');
    const renewalModal = document.getElementById('renewalModal');
    const btnCloseRenewModal = document.getElementById('btnCloseRenewModal');
    const renewForm = document.getElementById('renewForm');

    if (btnRenewPlan && renewalModal) {
        btnRenewPlan.addEventListener('click', () => {
            renewalModal.style.display = 'flex';
        });
    }

    if (btnCloseRenewModal && renewalModal) {
        btnCloseRenewModal.addEventListener('click', () => {
            renewalModal.style.display = 'none';
        });
    }

    if (renewForm) {
        renewForm.addEventListener('submit', handlePlanRenewal);
    }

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
        showToast('<i class="fa-solid fa-copy"></i> Review Link copied to clipboard!');
    });

    // Test customer page in new tab
    document.getElementById('btnTest').addEventListener('click', () => {
        if (!activeBusiness) return;
        const link = `${window.location.origin}/review?id=${activeBusiness.id}`;
        window.open(link, '_blank');
    });

    // Toggle switch live label and banner update
    const toggle = document.getElementById('bizEnabledToggle');
    if (toggle) {
        toggle.addEventListener('change', (e) => {
            const isEnabled = e.target.checked;
            updateStatusBadgeAndBanner(isEnabled);
        });
    }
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
            if (data.subscription) {
                renderSubscriptionBar(data.subscription);
            }
            showDashboardView(data.username);
            await loadBusinesses();
            await loadSubscription();
        } else {
            showLoginView();
        }
    } catch (err) {
        console.error('Auth check error:', err);
        showLoginView();
    }
}

// Handle User Registration (1-Month Free Plan)
async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('regUser').value.trim();
    const businessName = document.getElementById('regBizName').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const password = document.getElementById('regPass').value.trim();

    try {
        const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, businessName, phone, password })
        });
        const data = await res.json();

        if (data.success && data.token) {
            currentToken = data.token;
            localStorage.setItem('admin_token', currentToken);
            showToast('<i class="fa-solid fa-gift"></i> Registered! 1-Month Free Plan Activated');
            
            // Auto create business profile if provided
            if (businessName) {
                try {
                    await fetch('/api/businesses', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${currentToken}`
                        },
                        body: JSON.stringify({
                            name: businessName,
                            niche: 'General Service',
                            googleLink: 'https://www.google.com'
                        })
                    });
                } catch (err) {}
            }

            if (data.subscription) {
                renderSubscriptionBar(data.subscription);
            }

            showDashboardView(data.username);
            await loadBusinesses();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Registration failed'));
        }
    } catch (err) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Registration request failed');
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
            showToast('<i class="fa-solid fa-check"></i> Logged in successfully!');
            if (data.subscription) {
                renderSubscriptionBar(data.subscription);
            }
            showDashboardView(data.username);
            await loadBusinesses();
            await loadSubscription();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Invalid credentials'));
        }
    } catch (err) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Login request failed');
    }
}

// Fetch and render Subscription details
async function loadSubscription() {
    try {
        const res = await fetch('/api/plan/subscription', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.success && data.subscription) {
            renderSubscriptionBar(data.subscription);
        }
    } catch (e) {}
}

function renderSubscriptionBar(sub) {
    currentSubscription = sub;
    const planTitle = document.getElementById('planTitle');
    const planBadge = document.getElementById('planBadge');
    const planDaysLeft = document.getElementById('planDaysLeft');
    const btnRenewPlan = document.getElementById('btnRenewPlan');

    if (!planTitle || !planBadge) return;

    planTitle.innerText = sub.planName || 'Monthly Plan';
    
    if (sub.isExpired) {
        planBadge.className = 'chip chip-disabled';
        planBadge.innerHTML = '<i class="fa-solid fa-circle-xmark" style="color: #ef4444;"></i> Expired';
        if (planDaysLeft) planDaysLeft.innerHTML = '<span style="color: #ef4444;">Expired. Please renew for ₹99 to reactivate review pages.</span>';
        if (btnRenewPlan) {
            btnRenewPlan.innerHTML = '<i class="fa-solid fa-bolt"></i> <span>Reactivate Now (₹99)</span>';
            btnRenewPlan.style.background = '#ef4444';
        }
    } else {
        planBadge.className = 'chip active';
        planBadge.innerHTML = `<i class="fa-solid fa-circle-check" style="color: #10b981;"></i> ${sub.status || 'Active'}`;
        if (planDaysLeft) {
            planDaysLeft.innerHTML = `<span style="color: #0f172a; font-weight: 700;">${sub.daysRemaining} days remaining</span> • After validity: <b>₹99/month</b>`;
        }
        if (btnRenewPlan) {
            btnRenewPlan.innerHTML = '<i class="fa-solid fa-bolt"></i> <span>Renew Plan (₹99/mo)</span>';
            btnRenewPlan.style.background = 'var(--primary)';
        }
    }
}

// Handle Plan Renewal (₹99/month)
async function handlePlanRenewal(e) {
    e.preventDefault();
    const paymentMethod = document.getElementById('renewPaymentMethod').value;
    const paymentRef = document.getElementById('renewRef').value.trim();

    try {
        const res = await fetch('/api/plan/renew', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentToken}`
            },
            body: JSON.stringify({ paymentMethod, paymentRef })
        });
        const data = await res.json();

        if (data.success) {
            showToast('<i class="fa-solid fa-circle-check"></i> Plan renewed for 30 days! (₹99)');
            document.getElementById('renewalModal').style.display = 'none';
            if (data.subscription) {
                renderSubscriptionBar(data.subscription);
            }
            await loadBusinesses();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Renewal failed'));
        }
    } catch (err) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error processing renewal');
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
    showToast('<i class="fa-solid fa-right-from-bracket"></i> Logged out');
}

let currentUsername = localStorage.getItem('logged_username') || '';

function showLoginView() {
    document.getElementById('loginSection').style.display = 'block';
    document.getElementById('dashboardSection').style.display = 'none';
    document.getElementById('headerAuthArea').innerHTML = `
        <span style="font-size: 0.85rem; color: #64748b; font-weight: 600;">
            <i class="fa-solid fa-lock"></i> Portal Locked
        </span>
    `;
}

function showDashboardView(username) {
    if (username) {
        currentUsername = username;
        localStorage.setItem('logged_username', username);
    }
    const displayName = currentUsername || 'User';

    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('dashboardSection').style.display = 'block';
    document.getElementById('headerAuthArea').innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 0.84rem; color: #334155; font-weight: 600;">
                <i class="fa-solid fa-circle-user" style="color: var(--primary);"></i> <b>${escapeHtml(displayName)}</b>
            </span>
            <button id="btnLogout" class="btn btn-outline" style="padding: 6px 12px; font-size: 0.8rem;">
                <i class="fa-solid fa-right-from-bracket"></i> Logout
            </button>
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
                selectBusiness(businesses[0]);
            } else {
                prepareAddNewBusiness();
            }
        }
    } catch (err) {
        console.error('Error loading businesses:', err);
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Could not load saved businesses');
    }
}

// Update active badge and warning banner for current business
function updateStatusBadgeAndBanner(isEnabled) {
    const activeBadge = document.getElementById('activeBadge');
    const disabledBanner = document.getElementById('disabledBanner');
    const toggle = document.getElementById('bizEnabledToggle');
    const toggleLabel = document.getElementById('bizEnabledLabel');

    if (activeBadge) {
        activeBadge.style.display = 'inline-block';
        if (isEnabled) {
            activeBadge.className = 'chip active';
            activeBadge.innerHTML = '<i class="fa-solid fa-circle-check" style="color: #10b981;"></i> Active';
        } else {
            activeBadge.className = 'chip chip-disabled';
            activeBadge.innerHTML = '<i class="fa-solid fa-circle-pause" style="color: #94a3b8;"></i> Disabled';
        }
    }

    if (disabledBanner) {
        disabledBanner.style.display = isEnabled ? 'none' : 'block';
    }

    if (toggle) {
        toggle.checked = isEnabled;
    }

    if (toggleLabel) {
        toggleLabel.innerText = isEnabled 
            ? 'Active (Accepting reviews)' 
            : 'Disabled (Reviews are paused)';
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
        const isEnabled = biz.enabled !== false;
        const card = document.createElement('div');
        card.className = `biz-card ${activeBusiness && activeBusiness.id === biz.id ? 'active' : ''} ${!isEnabled ? 'is-disabled' : ''}`;
        card.innerHTML = `
            <div>
                <div class="biz-card-top">
                    <div class="biz-card-name">${escapeHtml(biz.name)}</div>
                    <div style="display: flex; gap: 6px; align-items: center;">
                        <span class="chip ${isEnabled ? 'active' : 'chip-disabled'}" style="font-size: 0.72rem; padding: 2px 8px;">
                            <i class="fa-solid ${isEnabled ? 'fa-circle-check' : 'fa-circle-pause'}" style="color: ${isEnabled ? '#10b981' : '#94a3b8'};"></i>
                            ${isEnabled ? 'Active' : 'Disabled'}
                        </span>
                        <span class="chip" style="font-size: 0.72rem; padding: 2px 8px;">
                            <i class="fa-solid fa-star" style="color: var(--google-yellow);"></i> 5.0
                        </span>
                    </div>
                </div>
                <div class="biz-card-niche"><i class="fa-solid fa-tag"></i> ${escapeHtml(biz.niche)}</div>
            </div>
            <div class="biz-card-actions">
                <button class="btn btn-outline btn-xs" onclick="selectBusinessById('${biz.id}')">
                    <i class="fa-solid fa-qrcode"></i> View QR
                </button>
                <button class="btn btn-outline btn-xs" onclick="editBusinessById('${biz.id}')">
                    <i class="fa-solid fa-pen-to-square"></i> Edit
                </button>
                <button class="btn ${isEnabled ? 'btn-toggle-active' : 'btn-toggle-disabled'} btn-xs" onclick="toggleBusinessStatus('${biz.id}', event)" title="Click to ${isEnabled ? 'Disable' : 'Enable'}">
                    <i class="fa-solid ${isEnabled ? 'fa-toggle-on' : 'fa-toggle-off'}"></i>
                    ${isEnabled ? 'Enabled' : 'Disabled'}
                </button>
                <button class="btn btn-danger-outline btn-xs" onclick="deleteBusinessById('${biz.id}')">
                    <i class="fa-solid fa-trash"></i> Delete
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
    document.getElementById('bizLocation').value = biz.location || '';
    document.getElementById('bizKeywords').value = biz.seoKeywords || '';
    document.getElementById('aiModel').value = biz.aiModel || 'meta-llama/llama-3.3-70b-instruct';

    document.getElementById('previewBizName').innerText = biz.name;
    document.getElementById('previewNiche').innerText = biz.niche;

    const isEnabled = biz.enabled !== false;
    updateStatusBadgeAndBanner(isEnabled);

    const modeIcon = document.getElementById('formModeIcon');
    modeIcon.className = 'fa-solid fa-pen-to-square';
    document.getElementById('formModeTitle').innerText = 'Edit Business Details';
    document.getElementById('btnSaveBiz').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> <span>Save Changes</span>';
    document.getElementById('btnCancelEdit').style.display = 'none';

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

window.toggleBusinessStatus = async function(id, event) {
    if (event) event.stopPropagation();

    try {
        const res = await fetch(`/api/businesses/${id}/toggle`, {
            method: 'PATCH',
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.success) {
            const biz = businesses.find(b => b.id === id);
            if (biz) {
                biz.enabled = data.enabled;
            }
            if (activeBusiness && activeBusiness.id === id) {
                activeBusiness.enabled = data.enabled;
                updateStatusBadgeAndBanner(data.enabled);
            }
            showToast(`<i class="fa-solid ${data.enabled ? 'fa-circle-check' : 'fa-circle-pause'}"></i> Business ${data.enabled ? 'Enabled' : 'Disabled'}`);
            renderBusinessList();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Failed to toggle status'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error toggling status');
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
            showToast('<i class="fa-solid fa-trash"></i> Business deleted');
            await loadBusinesses();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Failed to delete'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error deleting business');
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
    document.getElementById('bizLocation').value = '';
    document.getElementById('bizKeywords').value = '';

    document.getElementById('previewBizName').innerText = 'New Business';
    document.getElementById('previewNiche').innerText = 'Category';

    updateStatusBadgeAndBanner(true);

    const modeIcon = document.getElementById('formModeIcon');
    modeIcon.className = 'fa-solid fa-plus';
    document.getElementById('formModeTitle').innerText = 'Add New Business QR Code';
    document.getElementById('btnSaveBiz').innerHTML = '<i class="fa-solid fa-plus"></i> <span>Create Business & QR</span>';
    document.getElementById('btnCancelEdit').style.display = 'inline-block';
    document.getElementById('activeBadge').style.display = 'none';

    renderBusinessList();
    const qrContainer = document.getElementById('qrcode');
    qrContainer.innerHTML = '<p style="color: #94a3b8; font-size: 0.85rem; padding: 40px 0;"><i class="fa-solid fa-qrcode"></i> Save details to generate QR</p>';
    document.getElementById('businessForm').scrollIntoView({ behavior: 'smooth' });
}

// Handle Form Save (Create or Update)
async function handleSaveBusiness(e) {
    e.preventDefault();

    const name = document.getElementById('bizName').value.trim();
    const niche = document.getElementById('bizNiche').value.trim();
    const googleLink = document.getElementById('googleLink').value.trim();
    const location = document.getElementById('bizLocation') ? document.getElementById('bizLocation').value.trim() : '';
    const seoKeywords = document.getElementById('bizKeywords') ? document.getElementById('bizKeywords').value.trim() : '';
    const aiModel = document.getElementById('aiModel').value;
    const bizId = document.getElementById('currentBizId').value;
    const enabled = document.getElementById('bizEnabledToggle') ? document.getElementById('bizEnabledToggle').checked : true;

    const payload = { name, niche, googleLink, location, seoKeywords, aiModel, enabled };

    try {
        let res;
        if (isCreatingNew || !bizId) {
            res = await fetch('/api/businesses', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${currentToken}`
                },
                body: JSON.stringify(payload)
            });
        } else {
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
            showToast('<i class="fa-solid fa-check"></i> Business saved successfully!');
            await loadBusinesses();
            selectBusiness(data.business);
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Failed to save business'));
        }
    } catch (err) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error saving business');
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

function showToast(htmlMessage) {
    const toast = document.getElementById('toast');
    toast.innerHTML = htmlMessage;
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
