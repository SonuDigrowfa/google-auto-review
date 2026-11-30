const { MongoClient } = require('mongodb');
const fs = require('fs');
const path = require('path');
const dns = require('dns');

// On Windows / residential ISP DNS, ensure SRV record resolution works smoothly
try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {
    // Ignore if not supported
}

const IS_VERCEL = !!process.env.VERCEL;
const DATA_DIR = IS_VERCEL ? '/tmp' : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'businesses.json');
const INITIAL_DATA_FILE = path.join(__dirname, 'data', 'businesses.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const INITIAL_USERS_FILE = path.join(__dirname, 'data', 'users.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const INITIAL_SETTINGS_FILE = path.join(__dirname, 'data', 'settings.json');
const PAYMENTS_FILE = path.join(DATA_DIR, 'payments.json');
const INITIAL_PAYMENTS_FILE = path.join(__dirname, 'data', 'payments.json');

const DEFAULT_SETTINGS = {
    upiId: 'sonunishad.digrowfa@okaxis',
    payeeName: 'Sonu Nishad',
    planAmount: '99',
    qrImage: ''
};

// Global MongoDB connection cache (Serverless / Lambda connection reuse)
let cachedClient = null;
let cachedDb = null;
let isInitialized = false;

async function getDb() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        return null;
    }

    if (cachedDb) {
        return cachedDb;
    }

    try {
        const client = new MongoClient(uri, {
            serverSelectionTimeoutMS: 5000,
            connectTimeoutMS: 5000
        });
        await client.connect();
        cachedClient = client;
        cachedDb = client.db();

        // Seed initial collections if empty
        if (!isInitialized) {
            await seedInitialData(cachedDb);
            isInitialized = true;
        }

        return cachedDb;
    } catch (err) {
        console.warn('MongoDB connection failed, falling back to local storage:', err.message);
        return null;
    }
}

// Seed initial data from files if MongoDB collections are empty
async function seedInitialData(db) {
    try {
        // 1. Businesses
        const bizCol = db.collection('businesses');
        const bizCount = await bizCol.countDocuments();
        if (bizCount === 0) {
            let initial = [];
            if (fs.existsSync(INITIAL_DATA_FILE)) {
                try {
                    initial = JSON.parse(fs.readFileSync(INITIAL_DATA_FILE, 'utf8') || '[]');
                } catch (e) {}
            }
            if (initial.length > 0) {
                await bizCol.insertMany(initial.map(b => ({ ...b, _id: b.id })));
                console.log(`[MongoDB] Seeded ${initial.length} initial business(es)`);
            }
        }

        // 2. Settings
        const settingsCol = db.collection('settings');
        const settingsCount = await settingsCol.countDocuments();
        if (settingsCount === 0) {
            let initialSettings = DEFAULT_SETTINGS;
            if (fs.existsSync(INITIAL_SETTINGS_FILE)) {
                try {
                    initialSettings = Object.assign({}, DEFAULT_SETTINGS, JSON.parse(fs.readFileSync(INITIAL_SETTINGS_FILE, 'utf8') || '{}'));
                } catch (e) {}
            }
            await settingsCol.insertOne({ _id: 'payment_settings', ...initialSettings });
            console.log('[MongoDB] Seeded payment settings');
        }

        // 3. Users
        const usersCol = db.collection('users');
        const userCount = await usersCol.countDocuments();
        if (userCount === 0 && fs.existsSync(INITIAL_USERS_FILE)) {
            try {
                const initialUsers = JSON.parse(fs.readFileSync(INITIAL_USERS_FILE, 'utf8') || '[]');
                if (initialUsers.length > 0) {
                    await usersCol.insertMany(initialUsers.map(u => ({ ...u, _id: u.id })));
                }
            } catch (e) {}
        }
    } catch (err) {
        console.warn('[MongoDB] Error during initial seed:', err.message);
    }
}

// --- File Storage Fallbacks ---
function getFileBusinesses() {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            let initial = '[]';
            if (fs.existsSync(INITIAL_DATA_FILE)) initial = fs.readFileSync(INITIAL_DATA_FILE, 'utf8');
            try { fs.writeFileSync(DATA_FILE, initial, 'utf8'); } catch (e) {}
            return JSON.parse(initial || '[]');
        }
        return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8') || '[]');
    } catch (e) {
        return [];
    }
}

function saveFileBusinesses(list) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf8');
        return true;
    } catch (e) {
        return false;
    }
}

function getFileUsers() {
    try {
        if (!fs.existsSync(USERS_FILE)) {
            let initial = '[]';
            if (fs.existsSync(INITIAL_USERS_FILE)) initial = fs.readFileSync(INITIAL_USERS_FILE, 'utf8');
            try { fs.writeFileSync(USERS_FILE, initial, 'utf8'); } catch (e) {}
            return JSON.parse(initial || '[]');
        }
        return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8') || '[]');
    } catch (e) {
        return [];
    }
}

function saveFileUsers(list) {
    try {
        fs.writeFileSync(USERS_FILE, JSON.stringify(list, null, 2), 'utf8');
        return true;
    } catch (e) {
        return false;
    }
}

function getFileSettings() {
    try {
        if (!fs.existsSync(SETTINGS_FILE)) {
            if (fs.existsSync(INITIAL_SETTINGS_FILE)) {
                return JSON.parse(fs.readFileSync(INITIAL_SETTINGS_FILE, 'utf8') || JSON.stringify(DEFAULT_SETTINGS));
            }
            return DEFAULT_SETTINGS;
        }
        return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}'));
    } catch (e) {
        return DEFAULT_SETTINGS;
    }
}

function saveFileSettings(settings) {
    try {
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
        return true;
    } catch (e) {
        return false;
    }
}

function getFilePayments() {
    try {
        if (!fs.existsSync(PAYMENTS_FILE)) {
            if (fs.existsSync(INITIAL_PAYMENTS_FILE)) {
                return JSON.parse(fs.readFileSync(INITIAL_PAYMENTS_FILE, 'utf8') || '[]');
            }
            return [];
        }
        return JSON.parse(fs.readFileSync(PAYMENTS_FILE, 'utf8') || '[]');
    } catch (e) {
        return [];
    }
}

function saveFilePayments(list) {
    try {
        fs.writeFileSync(PAYMENTS_FILE, JSON.stringify(list, null, 2), 'utf8');
        return true;
    } catch (e) {
        return false;
    }
}

// --- Public Async DB API ---

async function getBusinesses() {
    const db = await getDb();
    if (!db) return getFileBusinesses();
    try {
        const docs = await db.collection('businesses').find({}).toArray();
        return docs.map(d => {
            const { _id, ...rest } = d;
            return { id: _id || rest.id, ...rest };
        });
    } catch (err) {
        console.error('[MongoDB] getBusinesses error:', err.message);
        return getFileBusinesses();
    }
}

async function saveBusinesses(list) {
    saveFileBusinesses(list); // Always keep local copy in sync
    const db = await getDb();
    if (!db) return true;
    try {
        const col = db.collection('businesses');
        // Clear and rewrite or bulk upsert
        await col.deleteMany({});
        if (list && list.length > 0) {
            await col.insertMany(list.map(b => ({ ...b, _id: b.id })));
        }
        return true;
    } catch (err) {
        console.error('[MongoDB] saveBusinesses error:', err.message);
        return false;
    }
}

async function getUsers() {
    const db = await getDb();
    if (!db) return getFileUsers();
    try {
        const docs = await db.collection('users').find({}).toArray();
        return docs.map(d => {
            const { _id, ...rest } = d;
            return { id: _id || rest.id, ...rest };
        });
    } catch (err) {
        console.error('[MongoDB] getUsers error:', err.message);
        return getFileUsers();
    }
}

async function saveUsers(list) {
    saveFileUsers(list);
    const db = await getDb();
    if (!db) return true;
    try {
        const col = db.collection('users');
        await col.deleteMany({});
        if (list && list.length > 0) {
            await col.insertMany(list.map(u => ({ ...u, _id: u.id })));
        }
        return true;
    } catch (err) {
        console.error('[MongoDB] saveUsers error:', err.message);
        return false;
    }
}

async function getPaymentSettings() {
    const db = await getDb();
    if (!db) return getFileSettings();
    try {
        const doc = await db.collection('settings').findOne({ _id: 'payment_settings' });
        if (doc) {
            const { _id, ...rest } = doc;
            return Object.assign({}, DEFAULT_SETTINGS, rest);
        }
        return DEFAULT_SETTINGS;
    } catch (err) {
        console.error('[MongoDB] getPaymentSettings error:', err.message);
        return getFileSettings();
    }
}

async function savePaymentSettings(settings) {
    saveFileSettings(settings);
    const db = await getDb();
    if (!db) return true;
    try {
        const col = db.collection('settings');
        await col.updateOne(
            { _id: 'payment_settings' },
            { $set: settings },
            { upsert: true }
        );
        return true;
    } catch (err) {
        console.error('[MongoDB] savePaymentSettings error:', err.message);
        return false;
    }
}

async function getPaymentRequests() {
    const db = await getDb();
    if (!db) return getFilePayments();
    try {
        const docs = await db.collection('payments').find({}).sort({ createdAt: -1 }).toArray();
        return docs.map(d => {
            const { _id, ...rest } = d;
            return { id: _id || rest.id, ...rest };
        });
    } catch (err) {
        console.error('[MongoDB] getPaymentRequests error:', err.message);
        return getFilePayments();
    }
}

async function savePaymentRequests(list) {
    saveFilePayments(list);
    const db = await getDb();
    if (!db) return true;
    try {
        const col = db.collection('payments');
        await col.deleteMany({});
        if (list && list.length > 0) {
            await col.insertMany(list.map(p => ({ ...p, _id: p.id })));
        }
        return true;
    } catch (err) {
        console.error('[MongoDB] savePaymentRequests error:', err.message);
        return false;
    }
}

async function testConnection() {
    const db = await getDb();
    if (!db) {
        return {
            connected: false,
            type: 'Local File System (Fallback)',
            message: 'MongoDB URI not set or connection timed out'
        };
    }
    const cols = await db.collections();
    const businessesCount = await db.collection('businesses').countDocuments();
    const usersCount = await db.collection('users').countDocuments();
    const paymentsCount = await db.collection('payments').countDocuments();

    return {
        connected: true,
        type: 'MongoDB Atlas (Cloud Permanent Storage)',
        database: db.databaseName,
        collections: cols.map(c => c.collectionName),
        stats: {
            businesses: businessesCount,
            users: usersCount,
            payments: paymentsCount
        }
    };
}

module.exports = {
    getBusinesses,
    saveBusinesses,
    getUsers,
    saveUsers,
    getPaymentSettings,
    savePaymentSettings,
    getPaymentRequests,
    savePaymentRequests,
    testConnection
};

