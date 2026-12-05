# MySewa · Safe home rentals in Malaysia

MySewa is a dynamic rental website that helps tenants in Malaysia find **safe, verified homes** and helps landlords list and manage them. It supports **UN SDG 9 (Industry, Innovation and Infrastructure)** by making renting digital, open and fair.

**Live site:** https://mysewa-my.vercel.app

> Group project for **BIC21203 Web Development**, Faculty of Computer Science and Information Technology, Universiti Tun Hussein Onn Malaysia (UTHM), Semester 1 2026/2027.

---

## Features

**For tenants**
- **Find homes**: search, filter (type, rent, bedrooms, pets, transport, verified) and sort.
- **Map**: every pinned home as a price tag; "Near me" sorts homes by distance.
- **AI Smart Match**: enter a budget, area, home type and priorities; Google Gemini ranks the best 5 homes and explains why.
- **Stability Score** (0–100): calculated automatically from verification, deposit fairness and tenant reviews.
- **Book a home**: calendar with booked days blocked, 1–24 months, demo payment of an optional booking fee, and a printable receipt.
- **My Rentals**: upcoming, active, completed and cancelled bookings; cancel before move-in; review a home after staying.
- **Messages**: ask a landlord a question and chat in real time.
- **SewaBot**: AI help chatbot (Gemini) that answers questions about MySewa and suggests real homes.

**For landlords**
- **Add / Edit property**: 4-step form with photo upload, amenities, address check and a map pin.
- **Manage Properties**: listings, statistics, bookings on your homes and a booking fee of your choice.
- One account can be both a tenant and a landlord.

**Account**
- Register, log in, edit profile, change password, become / stop being a landlord, delete account.

## Pages

| # | Page | Path |
|---|---|---|
| 1 | Landing | `/` |
| 2 | Login | `/login` |
| 3 | Register | `/register` |
| 4 | Home | `/home` |
| 5 | Find homes | `/properties` |
| 6 | Home details | `/property/:id` |
| 7 | AI Smart Match | `/smartmatch` |
| 8 | Map | `/map` |
| 9 | My Account | `/tenant-dashboard` |
| 10 | My Rentals | `/rental-history` |
| 11 | Manage Properties | `/landlord-dashboard` |
| 12 | Add / Edit property | `/add-property`, `/edit-property/:id` |
| 13 | Messages | `/messages` |
| 14 | Checkout | `/checkout` |
| 15 | Receipt | `/receipt/:id` |

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Lucide icons, Motion |
| Backend | Supabase (PostgreSQL, Auth, Storage, Row-Level Security, SQL functions) |
| Server code | Node.js serverless functions on Vercel (`api/match.ts`, `api/chat.ts`) |
| AI | Google Gemini API (`@google/genai`) |
| Maps | Leaflet + OpenStreetMap (Nominatim for address search) |
| Hosting | Vercel |

## Database

17 related PostgreSQL tables, including `users`, `properties`, `property_images`, `amenities`, `bookings`, `reviews`, `saved_listings`, `inquiries` and `inquiry_replies`. The full schema is in [`supabase/mysewa_database.sql`](supabase/mysewa_database.sql); changes are in the numbered migration files.

## Security

- **Row-Level Security** on every table: users only see and change their own data; landlords only see bookings and messages for their own homes.
- **Prices, booking fees and dates are checked in the database**, never trusted from the browser.
- Bookings and cancellations go through database functions with clear rules (no overlap, no booking your own home, cancel only before move-in).
- Input validation on every form and on the server; length limits; HTTPS-only image links.
- Passwords are hashed by Supabase Auth (bcrypt); deleting an account needs the password again.
- AI calls run on the server; the Gemini key never reaches the browser. Rate limits per user. Listing text is treated as untrusted data, so it cannot change what the AI does (prompt-injection protection).
- Payments are **simulated** (no card or bank details are collected).

## Run it on your computer (localhost)

**Requirements:** Node.js 20 or later, a Supabase project, a Gemini API key.

```bash
git clone https://github.com/ziling17/mysewa.git
cd mysewa
npm install
cp .env.example .env      # then fill in your own values
npm run dev               # opens http://localhost:3000
```

**Database setup:** in the Supabase SQL Editor, run `supabase/mysewa_database.sql` (or the numbered files `02_…` to `14_…` in order).

### Environment variables

| Name | Used for |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable (anon) key |
| `GEMINI_API_KEY` | Gemini API key (server only, for AI Smart Match and SewaBot) |

## Deploy

The site is deployed on **Vercel**. Add the three environment variables in Vercel → Settings → Environment Variables, then push to `main`.

## Team

| Name | Matric no. | Role |
|---|---|---|
| Ding Zi Ling | | Developer, presenter |
| | | |
| | | |
| | | |
| | | |

Section: ____

---

MySewa is a student project. Payments are demos and no real money is charged.
