// Customer Review Landing Page Logic

const urlParams = new URLSearchParams(window.location.search);
const bizId = urlParams.get('id');

let bizName = urlParams.get('biz') || 'Our Business';
let bizNiche = urlParams.get('niche') || 'Service';
let rawGoogleLink = urlParams.get('link') || '';
let aiModel = urlParams.get('model') || 'meta-llama/llama-3.3-70b-instruct';
let bizLocation = '';
let bizKeywords = '';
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

// Structured niche tags with FontAwesome icons (NO EMOJIS)
const NICHE_TAGS = {
    valet: [
        { icon: 'fa-square-parking', label: 'Prompt Valet Service' },
        { icon: 'fa-user-tie', label: 'Uniformed & Polite Drivers' },
        { icon: 'fa-shield-halved', label: 'Safe Car Handling' },
        { icon: 'fa-bolt', label: 'Fast Vehicle Pickup' },
        { icon: 'fa-calendar-check', label: 'Great Event Parking' },
        { icon: 'fa-thumbs-up', label: '100% Trustworthy' }
    ],
    parking: [
        { icon: 'fa-square-parking', label: 'Seamless Valet Parking' },
        { icon: 'fa-clock', label: 'Zero Waiting Time' },
        { icon: 'fa-car-side', label: 'Careful Drivers' },
        { icon: 'fa-shield-heart', label: 'Reliable & Secure' },
        { icon: 'fa-handshake', label: 'Professional Team' },
        { icon: 'fa-star', label: 'Top Class Service' }
    ],
    car: [
        { icon: 'fa-wrench', label: 'Expert Mechanics' },
        { icon: 'fa-bolt', label: 'Quick Turnaround' },
        { icon: 'fa-shield-check', label: 'Genuine Spare Parts' },
        { icon: 'fa-wallet', label: 'Transparent Pricing' },
        { icon: 'fa-car-on', label: 'Detailed Inspection' },
        { icon: 'fa-handshake', label: 'Honest Guidance' }
    ],
    hotel: [
        { icon: 'fa-bed', label: 'Spacious & Clean Rooms' },
        { icon: 'fa-bell-concierge', label: 'Prompt Room Service' },
        { icon: 'fa-utensils', label: 'Delicious Breakfast' },
        { icon: 'fa-location-dot', label: 'Prime Location' },
        { icon: 'fa-heart', label: 'Warm Hospitality' },
        { icon: 'fa-shield-halved', label: 'Safe & Peaceful' }
    ],
    restaurant: [
        { icon: 'fa-utensils', label: 'Delicious Food' },
        { icon: 'fa-bolt', label: 'Fast Service' },
        { icon: 'fa-heart', label: 'Polite Staff' },
        { icon: 'fa-wand-magic-sparkles', label: 'Clean & Hygienic' },
        { icon: 'fa-leaf', label: 'Fresh Ingredients' },
        { icon: 'fa-wallet', label: 'Value for Money' }
    ],
    cafe: [
        { icon: 'fa-mug-hot', label: 'Great Coffee' },
        { icon: 'fa-cookie-bite', label: 'Fresh Pastries' },
        { icon: 'fa-couch', label: 'Cozy Ambiance' },
        { icon: 'fa-wifi', label: 'Fast WiFi' },
        { icon: 'fa-heart', label: 'Friendly Staff' },
        { icon: 'fa-music', label: 'Good Music' }
    ],
    salon: [
        { icon: 'fa-scissors', label: 'Skilled Stylist' },
        { icon: 'fa-spa', label: 'Relaxing Atmosphere' },
        { icon: 'fa-spray-can', label: 'Premium Products' },
        { icon: 'fa-wand-magic-sparkles', label: 'Super Hygienic' },
        { icon: 'fa-heart', label: 'Courteous Staff' },
        { icon: 'fa-thumbs-up', label: '100% Satisfied' }
    ],
    clinic: [
        { icon: 'fa-stethoscope', label: 'Gentle Doctor' },
        { icon: 'fa-clock', label: 'Zero Waiting Time' },
        { icon: 'fa-hand-holding-medical', label: 'Sanitized Clinic' },
        { icon: 'fa-user-nurse', label: 'Helpful Staff' },
        { icon: 'fa-clipboard-check', label: 'Clear Guidance' },
        { icon: 'fa-heart-pulse', label: 'Caring Treatment' }
    ],
    gym: [
        { icon: 'fa-dumbbell', label: 'Modern Equipment' },
        { icon: 'fa-person-running', label: 'Great Trainers' },
        { icon: 'fa-shower', label: 'Clean Locker Rooms' },
        { icon: 'fa-fire-flame-curved', label: 'High Energy Vibe' },
        { icon: 'fa-music', label: 'Motivating Music' },
        { icon: 'fa-medal', label: 'Best Fitness Center' }
    ],
    retail: [
        { icon: 'fa-bag-shopping', label: 'Huge Variety' },
        { icon: 'fa-tags', label: 'Best Deals' },
        { icon: 'fa-heart', label: 'Helpful Staff' },
        { icon: 'fa-bolt', label: 'Quick Checkout' },
        { icon: 'fa-gem', label: 'Premium Quality' },
        { icon: 'fa-shirt', label: 'Trendy Collection' }
    ],
    general: [
        { icon: 'fa-star', label: 'Professional Service' },
        { icon: 'fa-bolt', label: 'Super Fast' },
        { icon: 'fa-heart', label: 'Friendly Team' },
        { icon: 'fa-thumbs-up', label: 'Highly Recommended' },
        { icon: 'fa-circle-check', label: 'Top Quality' },
        { icon: 'fa-wallet', label: 'Fair Pricing' }
    ]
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
                bizLocation = data.business.location || '';
                bizKeywords = data.business.seoKeywords || '';

                // If business is disabled or plan expired, pause reviews
                if (data.business.enabled === false) {
                    const formSection = document.getElementById('reviewFormSection');
                    const notice = document.getElementById('disabledNotice');
                    if (formSection) formSection.style.display = 'none';
                    if (notice) {
                        notice.style.display = 'block';
                        if (data.business.subscription && data.business.subscription.isExpired) {
                            notice.innerHTML = `
                                <div style="width: 56px; height: 56px; background: #fee2e2; color: #dc2626; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; margin: 0 auto 14px;">
                                    <i class="fa-solid fa-clock-rotate-left"></i>
                                </div>
                                <h3 style="font-size: 1.15rem; font-weight: 700; color: #1e293b; margin-bottom: 6px;">Plan Validity Expired</h3>
                                <p style="font-size: 0.88rem; color: #64748b; line-height: 1.5; margin: 0 auto;">
                                    This QR review page is currently expired. Please contact the business owner or renew in admin panel (₹99/month).
                                </p>
                            `;
                        }
                    }
                    document.getElementById('bizTitle').innerText = bizName;
                    document.getElementById('bizSubtitle').innerText = bizNiche;
                    document.getElementById('bizInitial').innerText = (bizName.trim()[0] || 'G').toUpperCase();
                    return;
                }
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

    // Setup character count listener
    const textarea = document.getElementById('reviewText');
    textarea.addEventListener('input', updateCharCount);

    // Setup interactive star rating
    initStarRating();

    // Auto generate initial review on load
    generateReview();
});

function updateCharCount() {
    const textarea = document.getElementById('reviewText');
    const countSpan = document.getElementById('charCount');
    if (textarea && countSpan) {
        countSpan.innerText = `${textarea.value.length} characters`;
    }
}

function initStarRating() {
    const stars = document.querySelectorAll('#starRating i');
    stars.forEach(star => {
        star.addEventListener('click', () => {
            const rating = parseInt(star.getAttribute('data-rating')) || 5;
            stars.forEach((s, idx) => {
                if (idx < rating) {
                    s.classList.remove('fa-regular');
                    s.classList.add('fa-solid');
                    s.style.color = '#FBBC04';
                } else {
                    s.classList.remove('fa-solid');
                    s.classList.add('fa-regular');
                    s.style.color = '#cbd5e1';
                }
            });
        });
    });
}

function setupSentimentChips() {
    const container = document.getElementById('sentimentChips');
    container.innerHTML = '';

    const lowerNiche = bizNiche.toLowerCase();
    const nicheKey = Object.keys(NICHE_TAGS).find(k => lowerNiche.includes(k)) || 'general';
    const tagList = NICHE_TAGS[nicheKey] || NICHE_TAGS.general;

    tagList.forEach(item => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.innerHTML = `<i class="fa-solid ${item.icon}"></i> ${item.label}`;
        chip.addEventListener('click', () => {
            chip.classList.toggle('active');
            if (chip.classList.contains('active')) {
                selectedHighlights.push(item.label);
            } else {
                selectedHighlights = selectedHighlights.filter(t => t !== item.label);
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
    refreshIcon.classList.add('fa-spin');
    textarea.value = 'AI is writing your personalized 5-star review...';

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
                businessId: bizId,
                businessName: bizName,
                niche: bizNiche,
                location: bizLocation,
                seoKeywords: bizKeywords,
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
        updateCharCount();
    } catch (err) {
        console.error('Error fetching review:', err);
        textarea.value = "Amazing service and wonderful experience. Definitely 5 stars!";
    } finally {
        isGenerating = false;
        refreshIcon.classList.remove('fa-spin');
    }
}

// 1-Tap Direct to Google Write Review (NO intermediate popups)
async function handleDirectPostToGoogle() {
    const text = document.getElementById('reviewText').value.trim();
    if (!text) {
        showToast('<i class="fa-solid fa-circle-exclamation"></i> Please wait for the review to generate or write one!');
        return;
    }

    const btn = document.getElementById('btnSubmitGoogle');
    btn.innerHTML = '<span><i class="fa-solid fa-check"></i> Copied! Opening Google...</span>';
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

function showToast(htmlMessage) {
    const toast = document.getElementById('toast');
    toast.innerHTML = htmlMessage;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
