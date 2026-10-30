// Customer Review Landing Page Logic

const urlParams = new URLSearchParams(window.location.search);
const bizId = urlParams.get('id');

let bizName = urlParams.get('biz') || 'Our Business';
let bizNiche = urlParams.get('niche') || 'Service';
let rawGoogleLink = urlParams.get('link') || '';
let aiModel = urlParams.get('model') || 'meta-llama/llama-3.3-70b-instruct';
let googleLink = 'https://www.google.com';

let currentLanguage = 'English';
let selectedHighlights = [];
let isGenerating = false;

// Ensure the Google URL points directly to Google's "Write a Review" screen
function getDirectReviewUrl(inputUrl) {
    if (!inputUrl) return 'https://www.google.com';

    let url = inputUrl.trim();

    // Bare Place ID (e.g. starts with ChIJ...)
    if (/^ChIJ[a-zA-Z0-9_-]+$/.test(url)) {
        return `https://search.google.com/local/writereview?placeid=${url}`;
    }

    // Google link with placeid param
    const placeIdMatch = url.match(/[?&]placeid=([a-zA-Z0-9_-]+)/i);
    if (placeIdMatch && placeIdMatch[1]) {
        return `https://search.google.com/local/writereview?placeid=${placeIdMatch[1]}`;
    }

    // g.page short link without /review
    if (url.includes('g.page/r/') && !url.endsWith('/review')) {
        return url.replace(/\/+$/, '') + '/review';
    }

    return url;
}

// Default niche tags
const NICHE_TAGS = {
    restaurant: ['😋 Delicious Food', '⚡ Fast Service', '💖 Polite Staff', '🧼 Clean & Hygienic', '🌿 Fresh Ingredients', '💰 Value for Money'],
    cafe: ['☕ Great Coffee', '🍰 Fresh Pastries', '🛋️ Cozy Ambiance', '⚡ Fast WiFi', '💖 Friendly Staff', '🎶 Good Music'],
    salon: ['✂️ Skilled Stylist', '💅 Relaxing Atmosphere', '🧴 Premium Products', '🧼 Super Hygienic', '💖 Courteous Staff', '💯 100% Satisfied'],
    clinic: ['🩺 Gentle Doctor', '⏱️ Zero Waiting Time', '🧼 Sanitized Clinic', '🤝 Helpful Staff', '📋 Clear Guidance', '💊 Caring Treatment'],
    gym: ['🏋️ Modern Equipment', '💪 Great Trainers', '🧼 Clean Locker Rooms', '🔥 High Energy Vibe', '🎵 Motivating Music', '🥇 Best Fitness Center'],
    retail: ['🛍️ Huge Variety', '🏷️ Best Deals', '🤝 Helpful Staff', '⚡ Quick Checkout', '💎 Premium Quality', '👗 Trendy Collection'],
    general: ['⭐ Professional Service', '⚡ Super Fast', '💖 Friendly Team', '👍 Highly Recommended', '💯 Top Quality', '💰 Fair Pricing']
};

document.addEventListener('DOMContentLoaded', async () => {
    // If ID is provided in query, fetch the business from server
    if (bizId) {
        try {
            const res = await fetch(`/api/businesses/${bizId}`);
            const data = await res.json();
            if (data.success && data.business) {
                bizName = data.business.name;
                bizNiche = data.business.niche;
                rawGoogleLink = data.business.googleLink;
                aiModel = data.business.aiModel || aiModel;
            }
        } catch (e) {
            console.warn('Could not fetch business by ID, using defaults', e);
        }
    }

    googleLink = getDirectReviewUrl(rawGoogleLink);

    // Populate header info
    document.getElementById('bizTitle').innerText = bizName;
    document.getElementById('bizSubtitle').innerText = bizNiche;
    document.getElementById('bizInitial').innerText = (bizName.trim()[0] || 'G').toUpperCase();

    // Setup tags based on niche
    setupSentimentChips();

    // Setup Language switchers
    setupLangButtons();

    // Setup Refresh button
    document.getElementById('btnRefresh').addEventListener('click', () => {
        generateReview();
    });

    // Setup Direct 1-Tap Submit Button (NO POPUP - Direct to Google Review Write screen)
    document.getElementById('btnSubmitGoogle').addEventListener('click', handleDirectPostToGoogle);

    // Auto generate initial review on load
    generateReview();
});

function setupSentimentChips() {
    const container = document.getElementById('sentimentChips');
    container.innerHTML = '';

    const lowerNiche = bizNiche.toLowerCase();
    const nicheKey = Object.keys(NICHE_TAGS).find(k => lowerNiche.includes(k)) || 'general';
    const tags = NICHE_TAGS[nicheKey] || NICHE_TAGS.general;

    tags.forEach(tag => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.innerText = tag;
        chip.addEventListener('click', () => {
            chip.classList.toggle('active');
            if (chip.classList.contains('active')) {
                selectedHighlights.push(tag.replace(/^[^\w\s]+/, '').trim());
            } else {
                selectedHighlights = selectedHighlights.filter(t => t !== tag.replace(/^[^\w\s]+/, '').trim());
            }
            generateReview();
        });
        container.appendChild(chip);
    });
}

function setupLangButtons() {
    const buttons = document.querySelectorAll('#langButtons .lang-btn');
    buttons.forEach(btn => {
        btn.addEventListener('click', () => {
            buttons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentLanguage = btn.getAttribute('data-lang');
            generateReview();
        });
    });
}

async function generateReview() {
    if (isGenerating) return;
    isGenerating = true;

    const textarea = document.getElementById('reviewText');
    const refreshIcon = document.getElementById('refreshIcon');
    refreshIcon.style.display = 'inline-block';
    refreshIcon.classList.add('pulse-loader');
    textarea.value = '✍️ AI is writing your 5-star review...';

    let clientSavedKey = '';
    const savedSettings = localStorage.getItem('google_review_booster_settings');
    if (savedSettings) {
        try {
            clientSavedKey = JSON.parse(savedSettings).openRouterKey || '';
        } catch (e) {}
    }

    try {
        const response = await fetch('/api/generate-review', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                businessName: bizName,
                niche: bizNiche,
                highlights: selectedHighlights,
                language: currentLanguage,
                apiKey: clientSavedKey,
                model: aiModel
            })
        });

        const data = await response.json();
        if (data.success && data.review) {
            textarea.value = data.review;
        } else {
            textarea.value = "Great experience! The staff was courteous and the service was top notch. Highly recommended!";
        }
    } catch (err) {
        console.error('Error fetching review:', err);
        textarea.value = "Amazing service and wonderful experience. Definitely 5 stars!";
    } finally {
        isGenerating = false;
        refreshIcon.classList.remove('pulse-loader');
    }
}

// 1-Tap Direct to Google Write Review (NO intermediate popups)
async function handleDirectPostToGoogle() {
    const text = document.getElementById('reviewText').value.trim();
    if (!text) {
        showToast('Please wait for the review to generate or write one!');
        return;
    }

    const btn = document.getElementById('btnSubmitGoogle');
    btn.innerHTML = '<span>✅ Copied! Opening Google...</span>';
    btn.style.backgroundColor = '#059669';

    // 1. Copy to clipboard
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
        } else {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            textArea.style.position = "fixed";
            textArea.style.left = "-9999px";
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
        }
    } catch (err) {
        console.warn('Clipboard copy error:', err);
    }

    // 2. Direct Redirect immediately to Google's "Write Review" box (NO POPUPS)
    setTimeout(() => {
        window.location.href = googleLink;
    }, 250);
}

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.innerText = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
