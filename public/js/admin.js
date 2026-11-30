// Admin Panel Logic: Multi-Business Management & Authentication

let currentToken = localStorage.getItem('admin_token') || '';
let businesses = [];
let activeBusiness = null;
let qrInstance = null;
let isMasterAdmin = false;
let currentUpiSettings = null;

// Copy text helper
function copyToClipboard(text, msg = 'Copied to clipboard!') {
    navigator.clipboard.writeText(text);
    showToast('<i class="fa-solid fa-copy"></i> ' + msg);
}

async function initApp() {
    initCategoryChips();
    setupEventListeners();
    await loadPublicPriceSettings();
    await checkAuth();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

async function loadPublicPriceSettings() {
    try {
        const res = await fetch('/api/payment/settings');
        const data = await res.json();
        if (data.success && data.settings) {
            currentUpiSettings = data.settings;
        }
    } catch (e) {}
}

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
            tabLogin.style.background = '#ffffff';
            tabLogin.style.boxShadow = '0 2px 6px rgba(0,0,0,0.06)';
            tabLogin.style.fontWeight = '700';

            tabRegister.classList.remove('active');
            tabRegister.style.color = '#64748b';
            tabRegister.style.background = 'transparent';
            tabRegister.style.boxShadow = 'none';
            tabRegister.style.fontWeight = '600';

            loginForm.style.display = 'block';
            registerForm.style.display = 'none';
        });

        tabRegister.addEventListener('click', () => {
            tabRegister.classList.add('active');
            tabRegister.style.color = 'var(--primary)';
            tabRegister.style.background = '#ffffff';
            tabRegister.style.boxShadow = '0 2px 6px rgba(0,0,0,0.06)';
            tabRegister.style.fontWeight = '700';

            tabLogin.classList.remove('active');
            tabLogin.style.color = '#64748b';
            tabLogin.style.background = 'transparent';
            tabLogin.style.boxShadow = 'none';
            tabLogin.style.fontWeight = '600';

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
    const btnCopyUpiId = document.getElementById('btnCopyUpiId');

    if (btnRenewPlan && renewalModal) {
        btnRenewPlan.addEventListener('click', async () => {
            await openRenewalModal();
        });
    }

    if (btnCloseRenewModal && renewalModal) {
        btnCloseRenewModal.addEventListener('click', () => {
            renewalModal.style.display = 'none';
        });
    }

    if (btnCopyUpiId) {
        btnCopyUpiId.addEventListener('click', () => {
            const upiId = document.getElementById('modalUpiIdText').innerText;
            if (upiId && upiId !== 'loading...') copyToClipboard(upiId, 'UPI ID copied!');
        });
    }

    if (renewForm) {
        renewForm.addEventListener('submit', handleUtrSubmission);
    }

    // Admin UPI Settings Form & Refresh
    const adminUpiForm = document.getElementById('adminUpiForm');
    if (adminUpiForm) {
        adminUpiForm.addEventListener('submit', handleSaveAdminUpi);
    }

    const btnRefreshPayments = document.getElementById('btnRefreshPayments');
    if (btnRefreshPayments) {
        btnRefreshPayments.addEventListener('click', loadAdminPaymentsList);
    }

    // Admin Users & Validity Control Listeners
    const btnRefreshUsers = document.getElementById('btnRefreshUsers');
    if (btnRefreshUsers) btnRefreshUsers.addEventListener('click', loadAdminUsersList);

    const adminUsersSearch = document.getElementById('adminUsersSearch');
    if (adminUsersSearch) adminUsersSearch.addEventListener('input', renderAdminUsersList);

    const adminUsersFilter = document.getElementById('adminUsersFilter');
    if (adminUsersFilter) adminUsersFilter.addEventListener('change', renderAdminUsersList);

    const btnAdminAddUser = document.getElementById('btnAdminAddUser');
    if (btnAdminAddUser) btnAdminAddUser.addEventListener('click', openCreateUserModal);

    const btnCloseEditUserModal = document.getElementById('btnCloseEditUserModal');
    if (btnCloseEditUserModal) {
        btnCloseEditUserModal.addEventListener('click', () => {
            document.getElementById('adminEditUserModal').style.display = 'none';
        });
    }

    const btnApplyCustomDays = document.getElementById('btnApplyCustomDays');
    if (btnApplyCustomDays) btnApplyCustomDays.addEventListener('click', handleApplyCustomDays);

    const btnApplyExactDate = document.getElementById('btnApplyExactDate');
    if (btnApplyExactDate) btnApplyExactDate.addEventListener('click', handleApplyExactDate);

    const adminEditUserForm = document.getElementById('adminEditUserForm');
    if (adminEditUserForm) adminEditUserForm.addEventListener('submit', handleSaveEditUser);

    const btnCloseCreateUserModal = document.getElementById('btnCloseCreateUserModal');
    if (btnCloseCreateUserModal) {
        btnCloseCreateUserModal.addEventListener('click', () => {
            document.getElementById('adminCreateUserModal').style.display = 'none';
        });
    }

    const adminCreateUserForm = document.getElementById('adminCreateUserForm');
    if (adminCreateUserForm) adminCreateUserForm.addEventListener('submit', handleCreateUser);

    // Sidebar Navigation & Mobile Drawer
    document.querySelectorAll('.sidebar-btn[data-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            switchDashboardTab(btn.getAttribute('data-tab'));
            closeMobileSidebar();
        });
    });

    const btnSidebarToggle = document.getElementById('btnSidebarToggle');
    if (btnSidebarToggle) {
        btnSidebarToggle.addEventListener('click', () => {
            document.getElementById('dashSidebar')?.classList.toggle('open');
            document.getElementById('sidebarOverlay')?.classList.toggle('open');
        });
    }

    const sidebarOverlay = document.getElementById('sidebarOverlay');
    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', closeMobileSidebar);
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

    // HD Poster & QR Download Actions
    const btnDownloadPng = document.getElementById('btnDownloadPng');
    if (btnDownloadPng) btnDownloadPng.addEventListener('click', downloadStandeeAsPng);

    const btnDownloadPdf = document.getElementById('btnDownloadPdf');
    if (btnDownloadPdf) btnDownloadPdf.addEventListener('click', downloadStandeeAsPdf);

    const btnDownloadQr = document.getElementById('btnDownloadQr');
    if (btnDownloadQr) btnDownloadQr.addEventListener('click', downloadQrOnly);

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
            isMasterAdmin = !!data.isAdmin;
            if (data.subscription) {
                renderSubscriptionBar(data.subscription);
            }
            showDashboardView(data.username);
            await loadBusinesses();
            await loadSubscription();
            if (isMasterAdmin) {
                await loadAdminUpiSettings();
                await loadAdminPaymentsList();
                await loadAdminUsersList();
            }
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
            isMasterAdmin = !!data.isAdmin;
            showToast('<i class="fa-solid fa-check"></i> Logged in successfully!');
            if (data.subscription) {
                renderSubscriptionBar(data.subscription);
            }
            showDashboardView(data.username);
            await loadBusinesses();
            await loadSubscription();
            if (isMasterAdmin) {
                await loadAdminUpiSettings();
                await loadAdminPaymentsList();
                await loadAdminUsersList();
            }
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
    const planMonthlyPriceText = document.getElementById('planMonthlyPriceText');
    const planBizCountBadge = document.getElementById('planBizCountBadge');

    if (!planTitle || !planBadge) return;

    planTitle.innerText = sub.planName || 'Monthly Plan';
    const amount = sub.planAmount || '99';
    
    if (planMonthlyPriceText) {
        planMonthlyPriceText.innerText = `₹${amount}/month`;
    }

    const allowed = isMasterAdmin ? 'Unlimited' : (sub.allowedBusinesses || 1);
    if (planBizCountBadge) {
        planBizCountBadge.innerHTML = `Businesses: <b>${businesses.length}/${allowed}</b>`;
    }

    if (sub.isExpired) {
        planBadge.className = 'chip chip-disabled';
        planBadge.innerHTML = '<i class="fa-solid fa-circle-xmark" style="color: #ef4444;"></i> Expired';
        if (planDaysLeft) planDaysLeft.innerHTML = `<span style="color: #ef4444;">Expired. Please renew for ₹${amount} to reactivate.</span>`;
        if (btnRenewPlan) {
            btnRenewPlan.innerHTML = `<i class="fa-solid fa-bolt"></i> <span>Reactivate Now (₹${amount})</span>`;
            btnRenewPlan.style.background = '#ef4444';
        }
    } else {
        planBadge.className = 'chip active';
        planBadge.innerHTML = `<i class="fa-solid fa-circle-check" style="color: #10b981;"></i> ${sub.status || 'Active'}`;
        if (planDaysLeft) {
            planDaysLeft.innerHTML = `<span style="color: #0f172a; font-weight: 700;">${sub.daysRemaining} days remaining</span>`;
        }
        if (btnRenewPlan) {
            btnRenewPlan.innerHTML = `<i class="fa-solid fa-qrcode"></i> <span>Pay / Renew Plan (₹${amount})</span>`;
            btnRenewPlan.style.background = 'var(--primary)';
        }
    }
}

let currentPaymentType = 'RENEWAL';

// Open Renewal Modal & Load Dynamic UPI QR
async function openRenewalModal(options = {}) {
    const isExtraBusiness = !!options.isExtraBusiness;
    currentPaymentType = isExtraBusiness ? 'EXTRA_BUSINESS' : 'RENEWAL';

    const modal = document.getElementById('renewalModal');
    if (!modal) return;
    modal.style.display = 'flex';

    try {
        const res = await fetch('/api/payment/settings');
        const data = await res.json();
        if (data.success && data.settings) {
            currentUpiSettings = data.settings;
            const amount = data.settings.planAmount || '99';
            document.getElementById('modalUpiIdText').innerText = data.settings.upiId || 'Not set';
            document.getElementById('modalPayeeNameText').innerText = `Payee: ${data.settings.payeeName || 'Admin'}`;
            
            const modalAmountSpan = document.getElementById('modalAmountSpan');
            if (modalAmountSpan) modalAmountSpan.innerText = `₹${amount}`;

            const modalTitleText = document.getElementById('modalTitleText');
            if (modalTitleText) {
                modalTitleText.innerHTML = isExtraBusiness ? `Buy Extra Slot <span id="modalAmountSpan" style="color: #10b981;">₹${amount}</span>` : `Scan & Pay <span id="modalAmountSpan" style="color: #10b981;">₹${amount}</span>`;
            }

            const modalPlanTypeDesc = document.getElementById('modalPlanTypeDesc');
            if (modalPlanTypeDesc) {
                modalPlanTypeDesc.innerText = isExtraBusiness ? 'Add 1 Additional Business' : 'Instant plan activation via UPI QR';
            }

            if (data.settings.qrImage) {
                document.getElementById('modalUpiQrImg').src = data.settings.qrImage;
            } else if (data.settings.upiId) {
                const note = isExtraBusiness ? encodeURIComponent('Extra Business Slot') : encodeURIComponent('Monthly Renewal');
                const upiUri = `upi://pay?pa=${encodeURIComponent(data.settings.upiId)}&pn=${encodeURIComponent(data.settings.payeeName || 'Admin')}&am=${amount}&cu=INR&tn=${note}`;
                const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;
                document.getElementById('modalUpiQrImg').src = qrUrl;
            }
        }

        // Check if user has pending verification
        const myReqsRes = await fetch('/api/payment/my-requests', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const myData = await myReqsRes.json();
        const pendingAlert = document.getElementById('paymentPendingAlert');
        if (myData.success && myData.requests && myData.requests.some(r => r.status === 'PENDING')) {
            if (pendingAlert) pendingAlert.style.display = 'block';
        } else {
            if (pendingAlert) pendingAlert.style.display = 'none';
        }
    } catch (e) {
        console.error('Error opening renewal modal:', e);
    }
}

// User: Submit UPI UTR Number
async function handleUtrSubmission(e) {
    e.preventDefault();
    const utrNumber = document.getElementById('renewRef').value.trim();
    const amount = currentUpiSettings && currentUpiSettings.planAmount ? currentUpiSettings.planAmount : '99';

    if (!utrNumber) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Please enter 12-digit UPI UTR number');
        return;
    }

    try {
        const res = await fetch('/api/payment/submit', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentToken}`
            },
            body: JSON.stringify({ 
                utrNumber, 
                amount,
                paymentType: currentPaymentType,
                note: currentPaymentType === 'EXTRA_BUSINESS' ? 'Extra Business Slot' : 'Plan Renewal'
            })
        });
        const data = await res.json();

        if (data.success) {
            showToast('<i class="fa-solid fa-check"></i> UTR submitted! Admin will verify and activate your plan');
            document.getElementById('renewRef').value = '';
            document.getElementById('paymentPendingAlert').style.display = 'block';
            setTimeout(() => {
                document.getElementById('renewalModal').style.display = 'none';
            }, 2500);
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Submission failed'));
        }
    } catch (err) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error submitting payment UTR');
    }
}

// Admin: Load and Populate UPI Settings Form
async function loadAdminUpiSettings() {
    try {
        const res = await fetch('/api/payment/settings');
        const data = await res.json();
        if (data.success && data.settings) {
            document.getElementById('adminUpiIdInput').value = data.settings.upiId || '';
            document.getElementById('adminPayeeNameInput').value = data.settings.payeeName || '';
            document.getElementById('adminPlanAmountInput').value = data.settings.planAmount || '99';
        }
    } catch (e) {}
}

// Admin: Save UPI Settings Form
async function handleSaveAdminUpi(e) {
    e.preventDefault();
    const upiId = document.getElementById('adminUpiIdInput').value.trim();
    const payeeName = document.getElementById('adminPayeeNameInput').value.trim();
    const planAmount = document.getElementById('adminPlanAmountInput').value.trim();

    try {
        const res = await fetch('/api/admin/payment-settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentToken}`
            },
            body: JSON.stringify({ upiId, payeeName, planAmount })
        });
        const data = await res.json();
        if (data.success) {
            showToast('<i class="fa-solid fa-check"></i> Admin UPI QR & Plan settings updated!');
            await loadPublicPriceSettings();
            await loadSubscription();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Failed to save settings'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error saving UPI settings');
    }
}

// Admin: Load User Payment Submissions List
async function loadAdminPaymentsList() {
    const container = document.getElementById('paymentRequestsList');
    if (!container) return;
    container.innerHTML = '<p style="color: #94a3b8; font-size: 0.85rem;">Loading submissions...</p>';

    try {
        const res = await fetch('/api/admin/payments', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();

        if (data.success && data.requests) {
            const pendingCount = data.requests.filter(r => r.status === 'PENDING').length;
            const pendingBadge = document.getElementById('sidebarPendingPayCount');
            if (pendingBadge) {
                pendingBadge.innerText = pendingCount;
                pendingBadge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
            }

            if (data.requests.length === 0) {
                container.innerHTML = '<p style="color: #64748b; font-size: 0.85rem; padding: 10px 0;">No payment requests submitted yet.</p>';
                return;
            }

            container.innerHTML = '';
            data.requests.forEach(req => {
                const isPending = req.status === 'PENDING';
                const isApproved = req.status === 'APPROVED';
                const isExtraBiz = req.paymentType === 'EXTRA_BUSINESS';

                const item = document.createElement('div');
                item.style.cssText = `background: ${isPending ? '#fffbeb' : (isApproved ? '#f0fdf4' : '#f8fafc')}; border: 1px solid ${isPending ? '#fde68a' : (isApproved ? '#bbf7d0' : '#e2e8f0')}; border-radius: 10px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;`;

                item.innerHTML = `
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <b style="font-size: 0.92rem; color: #0f172a;">${escapeHtml(req.username)}</b>
                            <span class="chip ${isApproved ? 'active' : (isPending ? 'chip-pending' : 'chip-disabled')}" style="font-size: 0.7rem; padding: 1px 7px;">
                                ${req.status}
                            </span>
                            ${isExtraBiz ? '<span class="chip" style="font-size: 0.7rem; padding: 1px 7px; background: #ede9fe; color: #6d28d9; border: 1px solid #ddd6fe;"><i class="fa-solid fa-plus"></i> Extra Business Slot</span>' : '<span class="chip" style="font-size: 0.7rem; padding: 1px 7px; background: #e0f2fe; color: #0369a1;"><i class="fa-solid fa-rotate"></i> Plan Renewal</span>'}
                        </div>
                        <div style="font-size: 0.8rem; color: #475569; margin-top: 2px;">
                            UTR: <b style="color: #0f172a; font-family: monospace;">${escapeHtml(req.utrNumber)}</b> • Amount: <b>₹${req.amount}</b>
                        </div>
                        <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 1px;">
                            ${new Date(req.createdAt).toLocaleString()}
                        </div>
                    </div>
                    <div style="display: flex; gap: 6px;">
                        ${isPending ? `
                            <button class="btn btn-primary btn-xs" onclick="adminActivateUserPlan('${req.id}', '${req.username}', '${req.paymentType || 'RENEWAL'}')" style="background: ${isExtraBiz ? '#8b5cf6' : '#10b981'}; border-color: ${isExtraBiz ? '#8b5cf6' : '#10b981'};">
                                <i class="fa-solid fa-check"></i> ${isExtraBiz ? 'Approve +1 Business (+30 Days)' : 'Approve & Activate (30 Days)'}
                            </button>
                            <button class="btn btn-danger-outline btn-xs" onclick="adminRejectPayment('${req.id}')">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        ` : (isApproved ? `
                            <span style="font-size: 0.78rem; color: #10b981; font-weight: 700;">
                                <i class="fa-solid fa-circle-check"></i> Activated
                            </span>
                        ` : `
                            <span style="font-size: 0.78rem; color: #ef4444; font-weight: 700;">
                                <i class="fa-solid fa-circle-xmark"></i> Rejected
                            </span>
                        `)}
                    </div>
                `;
                container.appendChild(item);
            });
        }
    } catch (e) {
        container.innerHTML = '<p style="color: #ef4444; font-size: 0.85rem;">Error loading payments</p>';
    }
}

// Global Admin Action: 1-Click Approve & Activate User Plan
window.adminActivateUserPlan = async function(requestId, username, paymentType = 'RENEWAL') {
    const isExtra = paymentType === 'EXTRA_BUSINESS';
    const confirmMsg = isExtra ? `Confirm payment for ${username}? This will add 1 EXTRA BUSINESS slot and 30 days validity.` : `Confirm payment received for ${username}? This will activate their plan for 30 days.`;
    if (!confirm(confirmMsg)) {
        return;
    }

    try {
        const res = await fetch('/api/admin/activate-plan', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentToken}`
            },
            body: JSON.stringify({ requestId, username, days: 30, paymentType })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`<i class="fa-solid fa-circle-check"></i> Plan activated for ${username}!`);
            await loadAdminPaymentsList();
            await loadAdminUsersList();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Activation failed'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error activating plan');
    }
};

window.adminRejectPayment = async function(requestId) {
    if (!confirm('Reject this payment request?')) return;

    try {
        const res = await fetch('/api/admin/reject-payment', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentToken}`
            },
            body: JSON.stringify({ requestId, reason: 'Invalid UTR' })
        });
        const data = await res.json();
        if (data.success) {
            showToast('Payment request rejected');
            await loadAdminPaymentsList();
        }
    } catch (e) {}
};

// ==========================================
// ADMIN: ALL USERS & MANUAL VALIDITY CONTROL
// ==========================================
let adminUsersCache = [];

async function loadAdminUsersList() {
    const container = document.getElementById('adminUsersList');
    if (!container) return;
    container.innerHTML = '<p style="color: #94a3b8; font-size: 0.85rem;">Loading users...</p>';

    try {
        const res = await fetch('/api/admin/users', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.users)) {
            adminUsersCache = data.users;
            const badge = document.getElementById('adminUsersCountBadge');
            if (badge) badge.innerText = `${adminUsersCache.length} User${adminUsersCache.length === 1 ? '' : 's'}`;
            const sideBadge = document.getElementById('sidebarUsersCount');
            if (sideBadge) sideBadge.innerText = adminUsersCache.length;
            renderAdminUsersList();
        } else {
            container.innerHTML = `<p style="color: #ef4444; font-size: 0.85rem;">${escapeHtml(data.error || 'Failed to load users')}</p>`;
        }
    } catch (e) {
        container.innerHTML = '<p style="color: #ef4444; font-size: 0.85rem;">Error loading users</p>';
    }
}

function renderAdminUsersList() {
    const container = document.getElementById('adminUsersList');
    if (!container) return;

    const search = (document.getElementById('adminUsersSearch')?.value || '').trim().toLowerCase();
    const filter = document.getElementById('adminUsersFilter')?.value || 'all';

    const filtered = adminUsersCache.filter(u => {
        const matchesSearch = !search ||
            u.username.toLowerCase().includes(search) ||
            (u.businessName && u.businessName.toLowerCase().includes(search)) ||
            (u.phone && u.phone.toLowerCase().includes(search));

        if (!matchesSearch) return false;
        if (filter === 'blocked') return !!u.isBlocked;
        if (filter === 'expired') return !u.isBlocked && u.subscription && u.subscription.isExpired;
        if (filter === 'expiring') return !u.isBlocked && u.subscription && !u.subscription.isExpired && u.subscription.daysRemaining <= 5;
        if (filter === 'active') return !u.isBlocked && u.subscription && !u.subscription.isExpired;
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = '<p style="color: #64748b; font-size: 0.85rem; padding: 12px 0;">No users match your filter.</p>';
        return;
    }

    container.innerHTML = '';
    filtered.forEach(u => {
        const sub = u.subscription || {};
        const isBlocked = !!u.isBlocked;
        const isExpired = !!sub.isExpired;
        const isExpiringSoon = !isExpired && sub.daysRemaining <= 5;

        let statusChip = '<span class="chip active" style="font-size: 0.7rem; padding: 1px 8px;">Active</span>';
        let cardBg = '#ffffff';
        let cardBorder = '#e2e8f0';

        if (isBlocked) {
            statusChip = '<span class="chip chip-disabled" style="font-size: 0.7rem; padding: 1px 8px; background: #fee2e2; color: #b91c1c;">Blocked</span>';
            cardBg = '#fef2f2';
            cardBorder = '#fecaca';
        } else if (isExpired) {
            statusChip = '<span class="chip chip-disabled" style="font-size: 0.7rem; padding: 1px 8px;">Expired</span>';
            cardBg = '#fff1f2';
            cardBorder = '#fecdd3';
        } else if (isExpiringSoon) {
            statusChip = '<span class="chip chip-pending" style="font-size: 0.7rem; padding: 1px 8px;">Expiring Soon</span>';
            cardBg = '#fffbeb';
            cardBorder = '#fde68a';
        }

        const expiryStr = sub.validUntil ? new Date(sub.validUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A';

        const card = document.createElement('div');
        card.style.cssText = `background: ${cardBg}; border: 1px solid ${cardBorder}; border-radius: 12px; padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;`;

        card.innerHTML = `
            <div style="min-width: 220px; flex: 1;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <b style="font-size: 0.95rem; color: #0f172a;"><i class="fa-solid fa-user" style="color: #6366f1;"></i> ${escapeHtml(u.username)}</b>
                    ${statusChip}
                    <span class="chip" style="font-size: 0.7rem; padding: 1px 8px; background: #eff6ff; color: #1d4ed8;">
                        <i class="fa-solid fa-store"></i> ${u.businessCount || 0}/${u.allowedBusinesses || 1} Biz
                    </span>
                </div>
                <div style="font-size: 0.8rem; color: #475569; margin-top: 4px;">
                    ${u.businessName ? `<span><b>${escapeHtml(u.businessName)}</b> • </span>` : ''}
                    ${u.phone ? `<span><i class="fa-solid fa-phone"></i> ${escapeHtml(u.phone)} • </span>` : ''}
                    <span>Validity: <b style="color: ${isExpired ? '#dc2626' : '#059669'};">${sub.daysRemaining || 0} days left</b> (till ${expiryStr})</span>
                </div>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                <button type="button" class="btn btn-outline btn-xs" onclick="adminQuickValidity('${u.id}', '${escapeHtml(u.username)}', 7)" title="Add 7 Days">+7d</button>
                <button type="button" class="btn btn-outline btn-xs" onclick="adminQuickValidity('${u.id}', '${escapeHtml(u.username)}', 30)" style="border-color: #10b981; color: #059669;" title="Add 30 Days">+30d</button>
                <button type="button" class="btn btn-outline btn-xs" onclick="adminQuickValidity('${u.id}', '${escapeHtml(u.username)}', 90)" title="Add 90 Days">+90d</button>
                <button type="button" class="btn btn-primary btn-xs" onclick="openEditUserModal('${u.id}')" style="background: #6366f1; border-color: #6366f1;">
                    <i class="fa-solid fa-sliders"></i> Manage
                </button>
                <button type="button" class="btn ${isBlocked ? 'btn-toggle-active' : 'btn-toggle-disabled'} btn-xs" onclick="adminToggleBlockUser('${u.id}', '${escapeHtml(u.username)}', ${isBlocked})" title="${isBlocked ? 'Unblock User' : 'Block User'}">
                    <i class="fa-solid ${isBlocked ? 'fa-unlock' : 'fa-ban'}"></i> ${isBlocked ? 'Unblock' : 'Block'}
                </button>
                <button type="button" class="btn btn-danger-outline btn-xs" onclick="adminDeleteUser('${u.id}', '${escapeHtml(u.username)}')" title="Delete User">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `;
        container.appendChild(card);
    });
}

window.adminQuickValidity = async function(userId, username, days) {
    try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/validity`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentToken}` },
            body: JSON.stringify({ mode: 'add', days })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`<i class="fa-solid fa-check"></i> ${data.message}`);
            await loadAdminUsersList();
            await loadBusinesses();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Failed to update validity'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error updating validity');
    }
};

window.adminToggleBlockUser = async function(userId, username, currentlyBlocked) {
    const action = currentlyBlocked ? 'Unblock' : 'Block';
    if (!confirm(`${action} user "${username}"?`)) return;

    try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentToken}` },
            body: JSON.stringify({ isBlocked: !currentlyBlocked })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`<i class="fa-solid fa-check"></i> User ${username} ${currentlyBlocked ? 'unblocked' : 'blocked'}!`);
            await loadAdminUsersList();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Action failed'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error updating user status');
    }
};

window.adminDeleteUser = async function(userId, username) {
    if (!confirm(`Permanently DELETE user "${username}" and all their businesses? This cannot be undone!`)) return;

    try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.success) {
            showToast(`<i class="fa-solid fa-trash"></i> ${data.message}`);
            await loadAdminUsersList();
            await loadBusinesses();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Delete failed'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error deleting user');
    }
};

window.openEditUserModal = function(userId) {
    const u = adminUsersCache.find(item => item.id === userId);
    if (!u) return;

    document.getElementById('editModalUserId').value = u.id;
    document.getElementById('editModalUsername').innerText = u.username;

    const sub = u.subscription || {};
    const expDate = sub.validUntil ? new Date(sub.validUntil) : new Date();
    document.getElementById('editModalValiditySummary').innerText =
        `${sub.daysRemaining || 0} days remaining • Expires: ${expDate.toLocaleDateString('en-IN')}`;

    document.getElementById('editModalCustomDays').value = '';
    document.getElementById('editModalExactDate').value = expDate.toISOString().split('T')[0];
    document.getElementById('editModalBizLimit').value = u.allowedBusinesses || 1;
    document.getElementById('editModalPhone').value = u.phone || '';
    document.getElementById('editModalBizName').value = u.businessName || '';
    document.getElementById('editModalNewPassword').value = '';
    document.getElementById('editModalIsBlocked').checked = !!u.isBlocked;

    document.getElementById('adminEditUserModal').style.display = 'flex';
};

async function updateModalUserValidity(payload) {
    const userId = document.getElementById('editModalUserId').value;
    if (!userId) return;

    try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/validity`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentToken}` },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            showToast(`<i class="fa-solid fa-check"></i> ${data.message}`);
            await loadAdminUsersList();
            await loadBusinesses();
            openEditUserModal(userId);
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Update failed'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error updating validity');
    }
}

window.adminQuickExtendUserModal = function(days) {
    updateModalUserValidity({ mode: 'add', days });
};

window.adminExpireUserModal = function() {
    if (!confirm('Expire this user\'s plan immediately?')) return;
    updateModalUserValidity({ mode: 'expire' });
};

function handleApplyCustomDays() {
    const days = parseInt(document.getElementById('editModalCustomDays').value, 10);
    if (isNaN(days) || days === 0) {
        showToast('Enter a valid non-zero number of days (e.g. 30 or -5)');
        return;
    }
    updateModalUserValidity({ mode: 'add', days });
}

function handleApplyExactDate() {
    const validUntil = document.getElementById('editModalExactDate').value;
    if (!validUntil) {
        showToast('Please select an expiry date');
        return;
    }
    updateModalUserValidity({ mode: 'set_date', validUntil });
}

async function handleSaveEditUser(e) {
    e.preventDefault();
    const userId = document.getElementById('editModalUserId').value;
    const allowedBusinesses = parseInt(document.getElementById('editModalBizLimit').value, 10) || 1;
    const phone = document.getElementById('editModalPhone').value.trim();
    const businessName = document.getElementById('editModalBizName').value.trim();
    const newPassword = document.getElementById('editModalNewPassword').value;
    const isBlocked = document.getElementById('editModalIsBlocked').checked;

    try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentToken}` },
            body: JSON.stringify({ allowedBusinesses, phone, businessName, newPassword, isBlocked })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`<i class="fa-solid fa-check"></i> ${data.message}`);
            document.getElementById('adminEditUserModal').style.display = 'none';
            await loadAdminUsersList();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Failed to save user settings'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error saving user settings');
    }
}

function openCreateUserModal() {
    document.getElementById('adminCreateUserForm').reset();
    document.getElementById('createModalDays').value = 30;
    document.getElementById('createModalBizLimit').value = 1;
    document.getElementById('adminCreateUserModal').style.display = 'flex';
}

async function handleCreateUser(e) {
    e.preventDefault();
    const username = document.getElementById('createModalUsername').value.trim();
    const password = document.getElementById('createModalPassword').value;
    const days = parseInt(document.getElementById('createModalDays').value, 10) || 30;
    const allowedBusinesses = parseInt(document.getElementById('createModalBizLimit').value, 10) || 1;
    const businessName = document.getElementById('createModalBizName').value.trim();
    const phone = document.getElementById('createModalPhone').value.trim();

    try {
        const res = await fetch('/api/admin/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentToken}` },
            body: JSON.stringify({ username, password, days, allowedBusinesses, businessName, phone })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`<i class="fa-solid fa-user-check"></i> ${data.message}`);
            document.getElementById('adminCreateUserModal').style.display = 'none';
            await loadAdminUsersList();
        } else {
            showToast('<i class="fa-solid fa-triangle-exclamation"></i> ' + (data.error || 'Failed to create user'));
        }
    } catch (e) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error creating user');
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

function switchDashboardTab(tabName) {
    document.querySelectorAll('.dash-tab-pane').forEach(pane => pane.classList.remove('active'));
    document.querySelectorAll('.sidebar-btn[data-tab]').forEach(btn => btn.classList.remove('active'));

    const targetPane = document.getElementById(`tab-${tabName}`);
    const targetBtn = document.querySelector(`.sidebar-btn[data-tab="${tabName}"]`);
    if (targetPane) targetPane.classList.add('active');
    if (targetBtn) targetBtn.classList.add('active');
}

function closeMobileSidebar() {
    document.getElementById('dashSidebar')?.classList.remove('open');
    document.getElementById('sidebarOverlay')?.classList.remove('open');
}

function showLoginView() {
    document.getElementById('loginSection').style.display = 'block';
    document.getElementById('dashboardSection').style.display = 'none';
    const btnSidebarToggle = document.getElementById('btnSidebarToggle');
    if (btnSidebarToggle) btnSidebarToggle.style.display = 'none';
    closeMobileSidebar();
    const headerPortalBadge = document.getElementById('headerPortalBadge');
    if (headerPortalBadge) {
        headerPortalBadge.innerText = 'Review Portal';
        headerPortalBadge.style.background = '#64748b';
    }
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
    
    // Header Portal Badge: "Admin Portal" only for master admin, "User Portal" for users
    const headerPortalBadge = document.getElementById('headerPortalBadge');
    if (headerPortalBadge) {
        if (isMasterAdmin) {
            headerPortalBadge.innerText = 'Admin Portal';
            headerPortalBadge.style.background = 'linear-gradient(135deg, #8b5cf6, #6366f1)';
        } else {
            headerPortalBadge.innerText = 'User Portal';
            headerPortalBadge.style.background = 'linear-gradient(135deg, #2563eb, #0284c7)';
        }
    }

    // Toggle Admin panels & sidebar group visibility
    const adminPanel = document.getElementById('adminPaymentsPanel');
    if (adminPanel) {
        adminPanel.style.display = isMasterAdmin ? 'block' : 'none';
    }
    const adminUsersPanel = document.getElementById('adminUsersPanel');
    if (adminUsersPanel) {
        adminUsersPanel.style.display = isMasterAdmin ? 'block' : 'none';
    }
    const sidebarAdminGroup = document.getElementById('sidebarAdminGroup');
    if (sidebarAdminGroup) {
        sidebarAdminGroup.style.display = isMasterAdmin ? 'block' : 'none';
    }
    const btnSidebarToggle = document.getElementById('btnSidebarToggle');
    if (btnSidebarToggle) {
        btnSidebarToggle.style.display = '';
    }

    document.getElementById('headerAuthArea').innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 0.84rem; color: #334155; font-weight: 600;">
                <i class="fa-solid fa-circle-user" style="color: var(--primary);"></i> <b>${escapeHtml(displayName)}</b> ${isMasterAdmin ? '<span class="chip active" style="font-size: 0.7rem; padding: 1px 6px;">Admin</span>' : ''}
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
            const sideBizBadge = document.getElementById('sidebarBizCount');
            if (sideBizBadge) sideBizBadge.innerText = businesses.length;
            if (data.allowedBusinesses && currentSubscription) {
                currentSubscription.allowedBusinesses = data.allowedBusinesses;
            }
            renderBusinessList();
            if (currentSubscription) {
                renderSubscriptionBar(currentSubscription);
            }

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
    const allowed = (currentSubscription && currentSubscription.allowedBusinesses) ? currentSubscription.allowedBusinesses : 1;
    if (!isMasterAdmin && businesses.length >= allowed) {
        showToast(`<i class="fa-solid fa-crown" style="color: #f59e0b;"></i> Plan limit reached (${allowed} business). Buy extra slot to add more.`);
        openRenewalModal({ isExtraBusiness: true });
        return;
    }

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
        if (data.requireUpgrade) {
            showToast(`<i class="fa-solid fa-crown" style="color: #f59e0b;"></i> ${data.error}`);
            openRenewalModal({ isExtraBusiness: true });
            return;
        }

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

// Update the QR code inside the preview card (High-Definition Retina 360px rendered into 180px)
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
        width: 360,
        height: 360,
        colorDark: '#0f172a',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.H
    });
}

// Download High-Definition Standee Poster as PNG
async function downloadStandeeAsPng() {
    const standee = document.getElementById('printableStandee');
    if (!standee) return;

    if (!activeBusiness && !document.getElementById('currentBizId').value) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Please select or create a business first');
        return;
    }

    const bizName = (activeBusiness ? activeBusiness.name : document.getElementById('bizName').value) || 'Business';
    const safeName = bizName.replace(/[^a-zA-Z0-9_-]/g, '_');

    showToast('<i class="fa-solid fa-spinner fa-spin"></i> Generating HD PNG Poster (300 DPI)...');

    try {
        const canvas = await html2canvas(standee, {
            scale: 3, // 3x Ultra-High Definition
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false
        });

        const link = document.createElement('a');
        link.download = `${safeName}_Standee_HD.png`;
        link.href = canvas.toDataURL('image/png', 1.0);
        link.click();

        showToast('<i class="fa-solid fa-circle-check"></i> HD PNG Standee downloaded!');
    } catch (err) {
        console.error('PNG download error:', err);
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error downloading PNG');
    }
}

// Download High-Definition Standee Poster as PDF (Print-Ready A4)
async function downloadStandeeAsPdf() {
    const standee = document.getElementById('printableStandee');
    if (!standee) return;

    if (!activeBusiness && !document.getElementById('currentBizId').value) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Please select or create a business first');
        return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> PDF generator loading, please retry');
        return;
    }

    const bizName = (activeBusiness ? activeBusiness.name : document.getElementById('bizName').value) || 'Business';
    const safeName = bizName.replace(/[^a-zA-Z0-9_-]/g, '_');

    showToast('<i class="fa-solid fa-spinner fa-spin"></i> Generating HD PDF Poster...');

    try {
        const canvas = await html2canvas(standee, {
            scale: 3, // High Resolution
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false
        });

        const imgData = canvas.toDataURL('image/png', 1.0);
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('p', 'mm', 'a4'); // A4: 210mm x 297mm

        const pageWidth = 210;
        const pageHeight = 297;
        const imgWidth = 160; // 160mm width with 25mm margins
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        const xOffset = (pageWidth - imgWidth) / 2;
        const yOffset = Math.max(16, (pageHeight - imgHeight) / 2);

        pdf.addImage(imgData, 'PNG', xOffset, yOffset, imgWidth, imgHeight, undefined, 'FAST');
        pdf.save(`${safeName}_Standee_HD.pdf`);

        showToast('<i class="fa-solid fa-circle-check"></i> HD PDF Standee downloaded!');
    } catch (err) {
        console.error('PDF download error:', err);
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error downloading PDF');
    }
}

// Download Raw QR Code in Ultra HD 1024x1024 PNG
async function downloadQrOnly() {
    if (!activeBusiness && !document.getElementById('currentBizId').value) {
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Please select or save a business first');
        return;
    }

    const bizId = activeBusiness ? activeBusiness.id : document.getElementById('currentBizId').value;
    const bizName = (activeBusiness ? activeBusiness.name : document.getElementById('bizName').value) || 'Business';
    const safeName = bizName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const reviewUrl = `${window.location.origin}/review?id=${bizId}`;

    showToast('<i class="fa-solid fa-spinner fa-spin"></i> Generating 1024px Ultra HD QR Code...');

    try {
        const tempDiv = document.createElement('div');
        tempDiv.style.position = 'absolute';
        tempDiv.style.left = '-9999px';
        document.body.appendChild(tempDiv);

        new QRCode(tempDiv, {
            text: reviewUrl,
            width: 1024,
            height: 1024,
            colorDark: '#0f172a',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.H
        });

        setTimeout(() => {
            const canvas = tempDiv.querySelector('canvas');
            const img = tempDiv.querySelector('img');
            const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : null);

            if (dataUrl) {
                const link = document.createElement('a');
                link.download = `${safeName}_QRCode_1024HD.png`;
                link.href = dataUrl;
                link.click();
                showToast('<i class="fa-solid fa-circle-check"></i> 1024px Ultra HD QR downloaded!');
            } else {
                showToast('<i class="fa-solid fa-triangle-exclamation"></i> Could not generate QR image');
            }

            document.body.removeChild(tempDiv);
        }, 150);
    } catch (e) {
        console.error('QR download error:', e);
        showToast('<i class="fa-solid fa-triangle-exclamation"></i> Error downloading QR Code');
    }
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
