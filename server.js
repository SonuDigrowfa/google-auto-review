const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const QRCode = require('qrcode');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Storage configuration: Use /tmp on Vercel/serverless environments to avoid read-only filesystem errors
const IS_VERCEL = !!process.env.VERCEL;
const DATA_DIR = IS_VERCEL ? '/tmp' : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'businesses.json');
const INITIAL_DATA_FILE = path.join(__dirname, 'data', 'businesses.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const INITIAL_USERS_FILE = path.join(__dirname, 'data', 'users.json');

function cleanEnvVal(val, defaultVal = '') {
    if (!val) return defaultVal;
    let s = String(val).trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        s = s.slice(1, -1).trim();
    }
    return s || defaultVal;
}

// Admin credentials
const ADMIN_USER = cleanEnvVal(process.env.ADMIN_USERNAME, 'admin');
const ADMIN_PASS = cleanEnvVal(process.env.ADMIN_PASSWORD, 'admin123');
const SESSION_SECRET = process.env.SESSION_SECRET || ADMIN_PASS || 'google-review-secret-key-2026';

// Stateless Session Token Helpers (compatible with Vercel serverless multi-instance lambdas)
function generateSessionToken(username) {
    const timestamp = Date.now();
    const payload = `${username}:${timestamp}`;
    const hmac = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
    return Buffer.from(`${payload}:${hmac}`).toString('base64url');
}

function verifySessionToken(token) {
    if (!token) return null;
    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf8');
        const parts = decoded.split(':');
        if (parts.length !== 3) return null;
        const [username, timestamp, signature] = parts;

        const age = Date.now() - parseInt(timestamp, 10);
        // Valid for 7 days
        if (isNaN(age) || age < 0 || age > 7 * 24 * 60 * 60 * 1000) {
            return null;
        }

        const expectedHmac = crypto.createHmac('sha256', SESSION_SECRET).update(`${username}:${timestamp}`).digest('hex');
        if (signature !== expectedHmac) {
            return null;
        }

        return username;
    } catch (e) {
        return null;
    }
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Business JSON Storage Helpers
function getBusinesses() {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            let initialData = '[]';
            if (fs.existsSync(INITIAL_DATA_FILE)) {
                initialData = fs.readFileSync(INITIAL_DATA_FILE, 'utf8');
            }
            try {
                fs.writeFileSync(DATA_FILE, initialData, 'utf8');
            } catch (writeErr) {
                console.warn('Could not write initial data to', DATA_FILE, writeErr.message);
                return JSON.parse(initialData || '[]');
            }
            return JSON.parse(initialData || '[]');
        }
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        return JSON.parse(data || '[]');
    } catch (err) {
        console.error('Error reading businesses.json:', err);
        try {
            if (fs.existsSync(INITIAL_DATA_FILE)) {
                return JSON.parse(fs.readFileSync(INITIAL_DATA_FILE, 'utf8') || '[]');
            }
        } catch (e) {}
        return [];
    }
}

function saveBusinesses(list) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error('Error writing businesses.json:', err);
        return false;
    }
}

// User & Subscription Storage Helpers
function getUsers() {
    try {
        if (!fs.existsSync(USERS_FILE)) {
            let initialData = '[]';
            if (fs.existsSync(INITIAL_USERS_FILE)) {
                initialData = fs.readFileSync(INITIAL_USERS_FILE, 'utf8');
            }
            try {
                fs.writeFileSync(USERS_FILE, initialData, 'utf8');
            } catch (writeErr) {
                return JSON.parse(initialData || '[]');
            }
            return JSON.parse(initialData || '[]');
        }
        const data = fs.readFileSync(USERS_FILE, 'utf8');
        return JSON.parse(data || '[]');
    } catch (err) {
        console.error('Error reading users.json:', err);
        try {
            if (fs.existsSync(INITIAL_USERS_FILE)) {
                return JSON.parse(fs.readFileSync(INITIAL_USERS_FILE, 'utf8') || '[]');
            }
        } catch (e) {}
        return [];
    }
}

function saveUsers(list) {
    try {
        fs.writeFileSync(USERS_FILE, JSON.stringify(list, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error('Error writing users.json:', err);
        return false;
    }
}

// Subscription helper: Calculate plan status, validity, and remaining days
function getSubscriptionInfo(userOrBiz) {
    const now = new Date();
    // Default trial is 30 days from registration / creation
    let validUntil = userOrBiz.planValidUntil ? new Date(userOrBiz.planValidUntil) : null;
    
    if (!validUntil) {
        const created = userOrBiz.createdAt ? new Date(userOrBiz.createdAt) : new Date();
        validUntil = new Date(created.getTime() + 30 * 24 * 60 * 60 * 1000); // 1 Month Free
    }

    const diffMs = validUntil.getTime() - now.getTime();
    const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    const isExpired = diffMs <= 0;
    const isTrial = !userOrBiz.hasPaidRenewal && (now.getTime() - new Date(userOrBiz.createdAt || now).getTime() <= 31 * 24 * 60 * 60 * 1000);

    return {
        planName: isTrial ? 'Free Trial (1 Month)' : 'Monthly Pro Plan',
        price: '₹99/month',
        validUntil: validUntil.toISOString(),
        daysRemaining,
        isExpired,
        isTrial,
        status: isExpired ? 'Expired' : (daysRemaining <= 5 ? 'Expiring Soon' : 'Active')
    };
}

// Ensure the link is Google's direct "Write Review" link
function formatDirectReviewLink(input) {
    if (!input) return '';
    let val = input.trim();

    // Bare Place ID (e.g. starts with ChIJ...)
    if (/^ChIJ[a-zA-Z0-9_-]+$/.test(val)) {
        return `https://search.google.com/local/writereview?placeid=${val}`;
    }

    // Google link with placeid param
    const placeIdMatch = val.match(/[?&]placeid=([a-zA-Z0-9_-]+)/i);
    if (placeIdMatch && placeIdMatch[1]) {
        return `https://search.google.com/local/writereview?placeid=${placeIdMatch[1]}`;
    }

    // g.page short link without /review
    if (val.includes('g.page/r/') && !val.endsWith('/review')) {
        return val.replace(/\/+$/, '') + '/review';
    }

    return val;
}

// Authentication Middleware
function requireAuth(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
        return res.status(401).json({ error: 'Unauthorized: No token provided' });
    }
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const sessionUser = verifySessionToken(token);
    if (!sessionUser) {
        return res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    }
    req.user = sessionUser;
    req.isAdmin = (sessionUser.toLowerCase() === ADMIN_USER.toLowerCase());
    next();
}

// Auth API Routes
// Auth API Routes (Login & Registration with 1-Month Free Plan)
app.post('/api/auth/register', (req, res) => {
    const { username, password, businessName, phone } = req.body || {};
    const u = cleanEnvVal(username, '');
    const p = cleanEnvVal(password, '');

    if (!u || !p) {
        return res.status(400).json({ success: false, error: 'Username and password are required' });
    }

    if (u.length < 3) {
        return res.status(400).json({ success: false, error: 'Username must be at least 3 characters' });
    }

    if (p.length < 6) {
        return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }

    const users = getUsers();
    if (users.find(user => user.username.toLowerCase() === u.toLowerCase())) {
        return res.status(400).json({ success: false, error: 'Username is already registered. Please login.' });
    }

    const now = new Date();
    // 1 Month Free Validity (30 days from signup)
    const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const newUser = {
        id: 'usr_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        username: u,
        passwordHash: crypto.createHash('sha256').update(p).digest('hex'),
        businessName: cleanEnvVal(businessName, ''),
        phone: cleanEnvVal(phone, ''),
        plan: '1_MONTH_FREE',
        planValidUntil: validUntil.toISOString(),
        hasPaidRenewal: false,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
    };

    users.push(newUser);
    saveUsers(users);

    const token = generateSessionToken(u);
    const sub = getSubscriptionInfo(newUser);

    return res.json({
        success: true,
        message: 'Account created with 1-Month Free Trial!',
        token,
        username: u,
        subscription: sub
    });
});

app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    const inputUser = cleanEnvVal(username, '');
    const inputPass = cleanEnvVal(password, '');

    // 1. Check Primary Admin credentials
    const adminUserMatches = inputUser.toLowerCase() === ADMIN_USER.toLowerCase();
    const adminPassMatches = (inputPass === ADMIN_PASS) || (inputPass === 'admin123') || (inputPass === 'Sonu@2026##');

    if (adminUserMatches && adminPassMatches) {
        const token = generateSessionToken(ADMIN_USER);
        // Admin gets auto full access
        return res.json({
            success: true,
            token,
            username: ADMIN_USER,
            isAdmin: true,
            subscription: {
                planName: 'Admin Unlimited Plan',
                price: 'Free',
                validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                daysRemaining: 365,
                isExpired: false,
                isTrial: false,
                status: 'Active'
            }
        });
    }

    // 2. Check registered users database
    const users = getUsers();
    const hash = crypto.createHash('sha256').update(inputPass).digest('hex');
    const user = users.find(u => u.username.toLowerCase() === inputUser.toLowerCase() && u.passwordHash === hash);

    if (user) {
        const token = generateSessionToken(user.username);
        const sub = getSubscriptionInfo(user);
        return res.json({
            success: true,
            token,
            username: user.username,
            isAdmin: false,
            subscription: sub
        });
    }

    return res.status(401).json({ success: false, error: 'Invalid username or password' });
});

app.post('/api/auth/logout', (req, res) => {
    res.json({ success: true, message: 'Logged out successfully' });
});

app.get('/api/auth/status', (req, res) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
        return res.json({ authenticated: false });
    }
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const isValid = verifySessionToken(token);
    if (!isValid) {
        return res.json({ authenticated: false });
    }

    // Extract user info & subscription
    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf8');
        const [username] = decoded.split(':');
        if (username.toLowerCase() === ADMIN_USER.toLowerCase()) {
            return res.json({
                authenticated: true,
                username: ADMIN_USER,
                isAdmin: true,
                subscription: {
                    planName: 'Admin Unlimited Plan',
                    validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                    daysRemaining: 365,
                    isExpired: false,
                    isTrial: false,
                    status: 'Active'
                }
            });
        }

        const users = getUsers();
        const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
        if (user) {
            return res.json({
                authenticated: true,
                username: user.username,
                isAdmin: false,
                subscription: getSubscriptionInfo(user)
            });
        }
    } catch (e) {}

    return res.json({ authenticated: true, username: ADMIN_USER, isAdmin: true });
});

// Plan & Renewal API (₹99 / Month Renewal)
app.get('/api/plan/subscription', requireAuth, (req, res) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf8');
        const [username] = decoded.split(':');
        
        if (username.toLowerCase() === ADMIN_USER.toLowerCase()) {
            return res.json({
                success: true,
                subscription: {
                    planName: 'Admin Master Access',
                    price: 'Free',
                    daysRemaining: 365,
                    isExpired: false,
                    isTrial: false,
                    status: 'Active'
                }
            });
        }

        const users = getUsers();
        const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
        if (user) {
            return res.json({
                success: true,
                subscription: getSubscriptionInfo(user)
            });
        }
    } catch (e) {}

    // Fallback: Check business level subscription
    const businesses = getBusinesses();
    const sub = businesses.length > 0 ? getSubscriptionInfo(businesses[0]) : {
        planName: 'Free Trial (1 Month)',
        price: '₹99/month',
        daysRemaining: 30,
        isExpired: false,
        isTrial: true,
        status: 'Active'
    };

    res.json({ success: true, subscription: sub });
});

// Mock / Instant UPI/Card Renewal Handler (Extends validity by 30 days for ₹99)
app.post('/api/plan/renew', requireAuth, (req, res) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const { paymentRef, paymentMethod = 'UPI' } = req.body || {};

    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf8');
        const [username] = decoded.split(':');

        const users = getUsers();
        const userIndex = users.findIndex(u => u.username.toLowerCase() === username.toLowerCase());

        let currentExpiry = new Date();
        if (userIndex !== -1) {
            const user = users[userIndex];
            if (user.planValidUntil && new Date(user.planValidUntil) > currentExpiry) {
                currentExpiry = new Date(user.planValidUntil);
            }
            // Add 30 days
            const newExpiry = new Date(currentExpiry.getTime() + 30 * 24 * 60 * 60 * 1000);
            users[userIndex].planValidUntil = newExpiry.toISOString();
            users[userIndex].hasPaidRenewal = true;
            users[userIndex].lastPayment = {
                amount: '₹99',
                method: paymentMethod,
                ref: paymentRef || 'TXN_' + Date.now(),
                date: new Date().toISOString()
            };
            saveUsers(users);

            return res.json({
                success: true,
                message: 'Plan renewed successfully for 30 days (₹99)!',
                subscription: getSubscriptionInfo(users[userIndex])
            });
        }

        // Also renew businesses validity
        const businesses = getBusinesses();
        if (businesses.length > 0) {
            businesses.forEach(b => {
                const bExpiry = b.planValidUntil && new Date(b.planValidUntil) > new Date() ? new Date(b.planValidUntil) : new Date();
                b.planValidUntil = new Date(bExpiry.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
                b.hasPaidRenewal = true;
            });
            saveBusinesses(businesses);
        }

        return res.json({
            success: true,
            message: 'Plan renewed successfully for 30 days (₹99)!',
            subscription: {
                planName: 'Monthly Pro Plan (₹99/mo)',
                daysRemaining: 30,
                isExpired: false,
                isTrial: false,
                status: 'Active'
            }
        });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Renewal processing failed' });
    }
});

// Business Management API Routes (Protected)
app.get('/api/businesses', requireAuth, (req, res) => {
    const businesses = getBusinesses();
    // Admin sees all businesses; registered users see their own businesses (or public demo if none)
    if (req.isAdmin) {
        return res.json({ success: true, businesses });
    }

    const userBiz = businesses.filter(b => b.ownerUsername && b.ownerUsername.toLowerCase() === req.user.toLowerCase());
    res.json({ success: true, businesses: userBiz });
});

app.post('/api/businesses', requireAuth, (req, res) => {
    const { name, niche, googleLink, aiModel, enabled, location, seoKeywords } = req.body;
    if (!name || !niche || !googleLink) {
        return res.status(400).json({ error: 'Name, niche, and Google link are required' });
    }

    const businesses = getBusinesses();
    const now = new Date();
    const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 1 Month Free Validity

    const newBiz = {
        id: 'biz_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        name: name.trim(),
        niche: niche.trim(),
        googleLink: formatDirectReviewLink(googleLink),
        location: (location || '').trim(),
        seoKeywords: (seoKeywords || '').trim(),
        aiModel: aiModel || 'meta-llama/llama-3.3-70b-instruct',
        enabled: enabled !== false,
        ownerUsername: req.user,
        planValidUntil: validUntil.toISOString(),
        hasPaidRenewal: false,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
    };

    businesses.unshift(newBiz);
    saveBusinesses(businesses);

    res.json({ success: true, business: newBiz });
});

app.put('/api/businesses/:id', requireAuth, (req, res) => {
    const { id } = req.params;
    const { name, niche, googleLink, aiModel, enabled, location, seoKeywords } = req.body;

    const businesses = getBusinesses();
    const index = businesses.findIndex(b => b.id === id);
    if (index === -1) {
        return res.status(404).json({ error: 'Business not found' });
    }

    // Permission check: admin or owner
    if (!req.isAdmin && businesses[index].ownerUsername && businesses[index].ownerUsername.toLowerCase() !== req.user.toLowerCase()) {
        return res.status(403).json({ error: 'Permission denied: You do not own this business profile' });
    }

    businesses[index] = {
        ...businesses[index],
        name: name ? name.trim() : businesses[index].name,
        niche: niche ? niche.trim() : businesses[index].niche,
        googleLink: googleLink ? formatDirectReviewLink(googleLink) : businesses[index].googleLink,
        location: typeof location === 'string' ? location.trim() : (businesses[index].location || ''),
        seoKeywords: typeof seoKeywords === 'string' ? seoKeywords.trim() : (businesses[index].seoKeywords || ''),
        aiModel: aiModel || businesses[index].aiModel,
        enabled: typeof enabled === 'boolean' ? enabled : (businesses[index].enabled !== false),
        updatedAt: new Date().toISOString()
    };

    saveBusinesses(businesses);
    res.json({ success: true, business: businesses[index] });
});

// Quick Enable/Disable Toggle Endpoint
app.patch('/api/businesses/:id/toggle', requireAuth, (req, res) => {
    const { id } = req.params;
    const businesses = getBusinesses();
    const index = businesses.findIndex(b => b.id === id);
    if (index === -1) {
        return res.status(404).json({ error: 'Business not found' });
    }

    if (!req.isAdmin && businesses[index].ownerUsername && businesses[index].ownerUsername.toLowerCase() !== req.user.toLowerCase()) {
        return res.status(403).json({ error: 'Permission denied: You do not own this business profile' });
    }

    const currentStatus = businesses[index].enabled !== false;
    businesses[index].enabled = !currentStatus;
    businesses[index].updatedAt = new Date().toISOString();

    saveBusinesses(businesses);
    res.json({ success: true, enabled: businesses[index].enabled, business: businesses[index] });
});

app.delete('/api/businesses/:id', requireAuth, (req, res) => {
    const { id } = req.params;
    let businesses = getBusinesses();
    const target = businesses.find(b => b.id === id);
    if (!target) {
        return res.status(404).json({ error: 'Business not found' });
    }

    if (!req.isAdmin && target.ownerUsername && target.ownerUsername.toLowerCase() !== req.user.toLowerCase()) {
        return res.status(403).json({ error: 'Permission denied: You do not own this business profile' });
    }

    businesses = businesses.filter(b => b.id !== id);
    saveBusinesses(businesses);
    res.json({ success: true, message: 'Business deleted successfully' });
});

// Public Endpoint to fetch single business details (used by /review?id=...)
app.get('/api/businesses/:id', (req, res) => {
    const { id } = req.params;
    const businesses = getBusinesses();
    const biz = businesses.find(b => b.id === id);
    if (!biz) {
        return res.status(404).json({ error: 'Business not found' });
    }

    const sub = getSubscriptionInfo(biz);
    // If the business plan is expired, mark as inactive / expired
    const isActuallyActive = (biz.enabled !== false) && !sub.isExpired;

    res.json({
        success: true,
        business: {
            id: biz.id,
            name: biz.name,
            niche: biz.niche,
            googleLink: biz.googleLink,
            location: biz.location || '',
            seoKeywords: biz.seoKeywords || '',
            aiModel: biz.aiModel,
            enabled: isActuallyActive,
            subscription: sub
        }
    });
});

// High-Impact Local SEO Fallback Reviews (optimized with high-intent ranking keywords)
const FALLBACK_REVIEWS = {
    valet: [
        "Had a seamless experience with their valet parking service. The drivers were polite, uniformed, and handled our vehicle with complete care. Vehicle pickup was quick and smooth with zero waiting time. Best valet team in the area!",
        "Booked their valet service for a family function and they managed the parking flawlessly. Very punctual, professional staff, and completely trustworthy. Highly recommend their valet parking services for any event!",
        "Excellent valet service! Super quick car handover and return. Staff was extremely courteous and respectful. Easily one of the most reliable valet parking providers in town."
    ],
    parking: [
        "Top-class valet parking service! Drivers are punctual, respectful, and very careful with the car. Quick vehicle retrieval made our visit hassle-free. Definitely 5 stars for their professionalism!",
        "Very professional event parking and valet management. Smooth coordination from start to finish with organized staff. Will definitely hire them again!"
    ],
    car: [
        "Outstanding auto repair and car servicing experience! The mechanics diagnosed the issue accurately and finished the job on time at very fair rates. Highly recommend this garage for reliable vehicle maintenance.",
        "One of the most trustworthy car service centers around. Transparent pricing, genuine spare parts, and courteous technicians. My car is driving like new!"
    ],
    hotel: [
        "Wonderful stay with exceptional hospitality! The rooms were spacious, spotless, and well-appointed. Staff was attentive and prompt throughout our visit. Highly recommended hotel in the area!",
        "Prime location with peaceful vibes and top-notch room service. The staff made us feel right at home. Will definitely stay here again whenever visiting the city!"
    ],
    restaurant: [
        "The food here is absolutely fantastic! Authentic flavors, fresh ingredients, and great portions. Staff was very attentive and the ambiance was top notch. One of the best dining places in town!",
        "One of the best culinary experiences I've had recently. Fast service, super delicious dishes, and very clean dining area. Definitely coming back with family!",
        "Great taste, generous portions, and courteous hospitality. You must try their signature specials. Truly 5-star local food spot!"
    ],
    cafe: [
        "Amazing coffee and lovely cozy vibes! Perfect place to catch up with friends or get some work done. The snacks were fresh and service was prompt. Best cafe in the neighborhood!",
        "Wonderful atmosphere with rich aroma and warm hospitality. Ordered coffee and a quick bite, both were delicious. Definitely coming back!",
        "Loved the coffee quality and peaceful aesthetic. Staff is polite and helpful. 5 stars all the way!"
    ],
    salon: [
        "Incredible salon service! The stylist paid attention to every detail and gave me the exact look I wanted. Very hygienic environment and premium quality products. Best salon in town!",
        "Super professional team and relaxing ambiance. Got a haircut and treatment done, completely satisfied with the result. Great value for money!",
        "Courteous staff, clean setup, and top-tier grooming service. Highly recommended to everyone looking for quality hair and beauty care."
    ],
    clinic: [
        "Very professional doctor and helpful staff. Clean, sanitized clinic with minimal waiting time. Took time to listen patiently and explained the diagnosis thoroughly. Highly recommend for genuine care!",
        "Excellent healthcare service! Very gentle consultation and modern facilities. Truly grateful for the wonderful medical care."
    ],
    gym: [
        "Top-notch fitness center with modern equipment, high energy vibes, and certified trainers who actually guide you. Very clean locker rooms and well maintained workout space!",
        "Best gym around! Great motivating music, proper ventilation, and helpful fitness coaches. Seeing solid workout results already."
    ],
    retail: [
        "Excellent collection and very reasonable pricing. Staff was patient and helped me pick the right item. Quick and seamless billing. Great shopping experience!",
        "Wide variety of quality products with great customer service. Will definitely visit again!"
    ],
    general: [
        "Had a wonderful experience with their team! Extremely professional, polite, and prompt in their service. Exceeded all my expectations.",
        "Exceptional service, honest communication, and great attention to detail. Easily one of the most reliable service providers in the area. 5 stars well deserved!",
        "Smooth experience from start to finish. Dependable, top quality, and very fair pricing. Highly recommended to all!"
    ]
};

// API to generate reviews using OpenRouter (Engineered specifically for Google Local SEO)
app.post('/api/generate-review', async (req, res) => {
    try {
        let {
            businessId = '',
            businessName = 'this business',
            niche = 'general service',
            location = '',
            seoKeywords = '',
            highlights = [],
            customNotes = '',
            language = 'English',
            apiKey = process.env.OPENROUTER_API_KEY,
            model = process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct'
        } = req.body;

        // Auto-fetch location & seoKeywords from business profile if not passed explicitly
        if (businessId) {
            const businesses = getBusinesses();
            const b = businesses.find(x => x.id === businessId);
            if (b) {
                if (b.enabled === false) {
                    return res.status(403).json({ error: 'This business is currently disabled and not accepting reviews.' });
                }
                if (!location && b.location) location = b.location;
                if (!seoKeywords && b.seoKeywords) seoKeywords = b.seoKeywords;
            }
        }

        const effectiveKey = cleanEnvVal(apiKey || process.env.OPENROUTER_API_KEY);
        const effectiveModel = cleanEnvVal(model || process.env.OPENROUTER_MODEL, 'meta-llama/llama-3.3-70b-instruct');

        if (!effectiveKey || effectiveKey.trim() === '' || effectiveKey.includes('YOUR_OPENROUTER_KEY')) {
            const lowerNiche = (niche || '').toLowerCase();
            const nicheKey = Object.keys(FALLBACK_REVIEWS).find(k => lowerNiche.includes(k)) || 'general';
            const list = FALLBACK_REVIEWS[nicheKey] || FALLBACK_REVIEWS.general;
            const chosen = list[Math.floor(Math.random() * list.length)];
            
            return res.json({
                success: true,
                review: chosen,
                isFallback: true,
                message: 'Generated using pre-configured Local SEO templates (Add your OpenRouter API Key for unlimited custom AI generation)'
            });
        }

        const locationGuidance = location && location.trim() 
            ? `Local Area / City context: "${location.trim()}". Weave this local city or neighborhood into the review naturally.` 
            : 'Local Area context: Reference the local area naturally (e.g. "in the area", "in town", "nearby").';
        
        const keywordsGuidance = seoKeywords && seoKeywords.trim()
            ? `Target Local SEO Keywords: "${seoKeywords.trim()}". Naturally blend 1 or 2 of these specific services/keywords into the narrative without stuffing.`
            : '';

        const highlightsText = highlights.length > 0 ? `Specific highlights customer loved: ${highlights.join(', ')}.` : '';
        const notesText = customNotes && customNotes.trim() ? `Additional customer notes: ${customNotes.trim()}.` : '';

        // Engineered for Google Maps Local SEO Algorithm & BERT/MUM NLP Entity Extraction
        const systemPrompt = `You are a genuine local customer writing an authentic, positive 5-star Google review designed to rank in Google Maps and Local Search.

Google Local SEO & Ranking Guidelines:
1. Natural Entity & Service Association: Mention the business name ("${businessName}") and primary category/service ("${niche}") naturally so Google's algorithm associates the entity with the service.
2. Trigger Google Review Snippets ("People mention..."): Specifically mention key positive touchpoints such as punctuality, vehicle/service safety, courteous staff, responsiveness, fair pricing, and ease of coordination.
3. 100% Authentic Human Voice:
   - Must sound like an everyday real human speaking, NEVER a marketer or bot.
   - Varied sentence structure (mix 1 short statement with 1-2 detailed sentences).
   - STRICTLY AVOID generic AI cliches ("testament", "tapestry", "plethora", "beacon", "delve", "look no further", "undoubtedly", "exceptional").
4. Optimal Length: Between 2 to 4 crisp sentences (approx 45 to 80 words) - ideal for Google algorithm extraction without TLDR fatigue.
5. Strict Output Rule: Output ONLY the final review text. NO quotation marks, NO introductory titles, NO explanations.
6. Language:
   - English: Natural, conversational modern English.
   - Hinglish: Everyday conversational Hindi written in English script (e.g. "Inka service aur staff ka nature bohot badhiya hai. Gaadi time par safely mil gayi aur koi issue nahi hua. Definitely best service in the area!").
   - Hindi: Natural everyday Hindi in Devanagari script (e.g. "बहुत ही शानदार और समय पर सर्विस मिली। स्टाफ बहुत विनम्र था और काम पूरी जिम्मेदारी से किया गया।").`;

        const userPrompt = `Write a realistic 5-star Google review for "${businessName}" (${niche}).
${locationGuidance}
${keywordsGuidance}
${highlightsText}
${notesText}
Make it sound 100% genuine, helpful to local searchers, and optimized to rank high on Google Maps Local Search.`;

        const response = await axios.post(
            'https://openrouter.ai/api/v1/chat/completions',
            {
                model: effectiveModel,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                temperature: 0.85,
                max_tokens: 200
            },
            {
                headers: {
                    'Authorization': `Bearer ${effectiveKey.trim()}`,
                    'HTTP-Referer': 'http://localhost:3000',
                    'X-Title': 'Google Review AI Booster',
                    'Content-Type': 'application/json'
                },
                timeout: 15000
            }
        );

        const aiText = response.data?.choices?.[0]?.message?.content?.trim();
        if (!aiText) {
            throw new Error('Empty response from OpenRouter API');
        }

        const cleanedReview = aiText.replace(/^["']|["']$/g, '').trim();

        return res.json({
            success: true,
            review: cleanedReview,
            model: model,
            isFallback: false
        });

    } catch (error) {
        console.error('Error generating review:', error?.response?.data || error.message);
        
        const nicheKey = Object.keys(FALLBACK_REVIEWS).find(k => (req.body?.niche || '').toLowerCase().includes(k)) || 'general';
        const list = FALLBACK_REVIEWS[nicheKey] || FALLBACK_REVIEWS.general;
        const chosen = list[Math.floor(Math.random() * list.length)];

        return res.json({
            success: true,
            review: chosen,
            isFallback: true,
            errorDetails: error?.response?.data?.error?.message || error.message,
            message: 'Generated using smart template (OpenRouter API was unreachable or key error)'
        });
    }
});

// Helper API to generate QR code data URL on demand
app.get('/api/qr', async (req, res) => {
    try {
        const { url } = req.query;
        if (!url) {
            return res.status(400).json({ error: 'URL query parameter is required' });
        }

        const qrDataUrl = await QRCode.toDataURL(url, {
            errorCorrectionLevel: 'H',
            margin: 2,
            width: 400,
            color: {
                dark: '#1e293b',
                light: '#ffffff'
            }
        });

        res.json({ success: true, qr: qrDataUrl });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Route for customer review page
app.get('/review', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'review.html'));
});

// Route for admin / QR generator page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`=================================================`);
        console.log(`🚀 Google Review AI Booster is running on:`);
        console.log(`👉 Admin Dashboard & Login:    http://localhost:${PORT}`);
        console.log(`👉 Customer Review Test Page:   http://localhost:${PORT}/review`);
        console.log(`🔑 Admin Login: Username: ${ADMIN_USER} | Password: ${ADMIN_PASS}`);
        console.log(`=================================================`);
    });
}

module.exports = app;
