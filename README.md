# 🌟 Google Review AI QR Booster (Powered by OpenRouter)

Ek powerful multi-business system jisme Admin Login aur multiple businesses ke liye personalized AI QR codes banane aur save karne ki suvidha hai.

---

## 🔐 Admin Login Details:
- **Dashboard URL**: [http://localhost:3000](http://localhost:3000)
- **Default Username**: `admin`
- **Default Password**: `admin123`
*(Aap credentials `.env` file me `ADMIN_USERNAME` aur `ADMIN_PASSWORD` change karke customize kar sakte hain)*

---

## 🏢 Multiple Business QR Management:
- **Save Unlimited Businesses**: Chahe Restaurant ho, Cafe, Salon, Gym, Clinic ya Retail store.
- **Persistent Storage**: Sare businesses `data/businesses.json` me safely save rehte hain.
- **Easy Operations**:
  - ➕ **Add New Business**: Naya business aur review link dalein.
  - ✏️ **Edit**: Kisi bhi business ka naam, category ya Google link update karein.
  - 🗑️ **Delete**: Kisi business ko remove karein.
  - 🖨️ **Print Standee Poster**: Har business ka apna personalized counter standee poster print karein.
  - 📋 **Copy Direct Link**: Direct review link copy karein (e.g. `http://localhost:3000/review?id=...`).

---

## 🎯 1-Tap Customer Review Flow (No Popup, Direct Write Screen):
1. Customer table ya counter par laga QR code scan karta hai.
2. Mobile par clean page open hota hai jisme **OpenRouter AI** us business ke niche ke mutabiq 5-star review automatically likh deta hai (English, Hinglish ya Hindi me).
3. Customer **"🚀 1-Tap: Post on Google Review"** dabata hai:
   - Review automatically copy hota hai.
   - **Bina kisi extra popup ya delay ke seedha Google ke Write Review box me chala jata hai!**
