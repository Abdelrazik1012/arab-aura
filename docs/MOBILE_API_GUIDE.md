# 📱 Arab Aura (3ARB AURA) — Mobile App Backend & API Integration Guide

> **Live Production Base URL:** `https://arab-aura.vercel.app/api`
> **Interactive Swagger UI Docs:** https://arab-aura.vercel.app/api/docs
> **OpenAPI 3.0.3 Spec (JSON):** https://arab-aura.vercel.app/api/openapi.json
> **Postman Collection (58 Endpoints):** https://raw.githubusercontent.com/Abdelrazik1012/arab-aura/main/arab-aura-backend/arab-aura-postman-collection.json
> **Backend Source Repository:** https://github.com/Abdelrazik1012/arab-aura

---

## 1. Quick Start & Standard Conventions

### Base URLs
| Environment | Base URL |
|---|---|
| **Production (Live — Recommended for Mobile Dev)** | `https://arab-aura.vercel.app/api` |
| **Local Development (Android Emulator)** | `http://10.0.2.2:8000/api` |
| **Local Development (iOS Simulator / Physical LAN)** | `http://localhost:8000/api` or `http://<YOUR_LAN_IP>:8000/api` |

### Required HTTP Headers
```http
Content-Type: application/json
Accept: application/json
Authorization: Bearer <JWT_TOKEN>   # Required on protected endpoints
```

### Standard Response Envelope
Every endpoint returns a consistent JSON wrapper:
```json
{
  "success": true,
  "message": "Arabic or English status message",
  "data": { ... }
}
```
Error responses (`400`, `401`, `403`, `404`, `500`):
```json
{
  "success": false,
  "message": "Clear error description"
}
```

### Pre-Seeded Test Accounts (Password for all: `password123`)
| Role | Email | Password |
|---|---|---|
| **Customer** | `customer@aura.com` | `password123` |
| **Seller** | `seller@aura.com` | `password123` |
| **Collector (Micro-Hub)** | `collector@aura.com` | `password123` |
| **Driver** | `driver@aura.com` | `password123` |
| **Super Admin** | `admin@aura.com` | `password123` |

---

## 2. Authentication, Profile & Push Notifications (`/auth`)

| Method | Endpoint | Auth | Request Body / Notes |
|---|---|---|---|
| `POST` | `/auth/register` | Public | `{ "name", "email", "password", "phone?", "username?", "role": "customer\|seller\|driver\|collector", "brandName?", "deviceToken?", "deviceType": "android\|ios" }` |
| `POST` | `/auth/login` | Public | `{ "email": "customer@aura.com", "password": "password123", "deviceToken?", "deviceType?" }` (also accepts `username` or `identifier`). Returns `{ token, accessToken, refreshToken, expiresIn: "7d", refreshExpiresIn: "30d", user }`. |
| `POST` | `/auth/google` | Public | `{ "email", "name", "avatar?", "googleId?", "role?" }` — Returns `{ token, accessToken, refreshToken, user }`. |
| `POST` | `/auth/refresh-token` | Public | `{ "refreshToken": "<30_DAY_REFRESH_TOKEN>" }` — Validates & **rotates** the refresh token, returning a brand-new `{ token, accessToken, refreshToken, user }`. Returns `401` if expired or revoked. |
| `POST` | `/auth/logout` | Bearer | Revokes the active `refreshToken` in MongoDB and clears `deviceToken` so old refresh tokens can never be reused. |
| `POST` | `/auth/forgot-password` | Public | `{ "identifier": "email_or_phone", "method": "email\|whatsapp" }` — Checks DB first (`404` if not registered). Sends 6-digit OTP via Gmail or returns WhatsApp deep link. **OTP is never exposed in response.** |
| `POST` | `/auth/verify-otp` | Public | `{ "identifier", "otpCode": "123456" }` |
| `POST` | `/auth/reset-password` | Public | `{ "identifier", "otpCode", "newPassword" }` |
| `GET` | `/auth/me` | Bearer | Returns current authenticated user object. |
| `PUT` | `/auth/profile` | Bearer | `{ "name?", "phone?", "email?", "avatar?" (URL or base64), "newPassword?", "socialLinks?" }` |
| `PUT` | `/auth/device-token` | Bearer | `{ "deviceToken": "<FCM_OR_APNS_TOKEN>", "deviceType": "android\|ios" }` — Register/refresh push token. |

---

## 3. Products, Categories & Reviews (`/products`)

| Method | Endpoint | Auth | Query / Body |
|---|---|---|---|
| `GET` | `/products/categories` | Public | Returns available apparel categories (cached). |
| `GET` | `/products` | Public | Query params: `?category=men_tshirts&search=polo&brand=Town+Team&minPrice=100&maxPrice=1500&page=1&limit=20` |
| `GET` | `/products/:id` | Public | Returns full product details (`titleAr`, `titleEn`, `price`, `sizes`, `colors`, `stock`, `image`, `material`, `brandName`). |
| `GET` | `/products/:id/reviews` | Public | Lists customer reviews for a product. |
| `POST` | `/products/:id/reviews` | Bearer | `{ "rating": 5, "comment": "خامة ممتازة ومقاس مظبوط" }` |
| `POST` | `/products` | Seller / Admin | `{ "titleAr", "titleEn?", "category", "price", "oldPrice?", "sizes": ["M","L"], "colors": ["Navy"], "image", "descriptionAr?", "stock": 20, "material?" }` |
| `PUT` | `/products/:id` | Seller / Admin | Partial product fields to update. |
| `DELETE` | `/products/:id` | Seller / Admin | Removes a product and invalidates catalog cache. |

---

## 4. Orders, State Machine & Doorstep OTP (`/orders`)

### Order State Machine (Enforced by Backend)
```
pending -> processing -> ready_for_collection -> collected_in_hub -> out_for_delivery -> delivered -> returned
```
*(Any invalid jump, such as `pending -> delivered`, returns `400 Bad Request` with `allowedTransitions`.)*

| Method | Endpoint | Auth | Request Body / Behavior |
|---|---|---|---|
| `POST` | `/orders` | Optional Bearer | Creates order + generates 4-digit doorstep OTP. `shippingType`: `"standard"` (35 EGP Micro-Hub) or `"express"` (60 EGP). `paymentMethod`: `"cod" \| "wallet" \| "card" \| "vodafone_cash" \| "fawry" \| "paypal"`. |
| `GET` | `/orders/my-orders` | Bearer | Lists orders placed by the logged-in customer. |
| `GET` | `/orders/:id` | Public / Bearer | Fetch order by MongoDB `_id` or `orderNumber` (e.g. `ORD-123456`). |
| `PUT` | `/orders/:id/status` | Bearer | `{ "status": "ready_for_collection", "driverName?" }` |
| `POST` | `/orders/:id/verify-otp` | Driver / Bearer | `{ "otpCode": "4821" }` — Marks order `delivered` and **automatically settles wallets**: Seller `+92%`, Platform `8%`, Driver `+25 EGP`. |

**Sample `POST /api/orders` Body:**
```json
{
  "items": [
    {
      "productId": "67a1b2c3d4e5f67890123456",
      "titleAr": "تيشيرت بولو قطن مصري",
      "brandName": "Town Team",
      "price": 550,
      "quantity": 2,
      "size": "L",
      "color": "Navy"
    }
  ],
  "shippingType": "standard",
  "paymentMethod": "cod",
  "shippingAddress": {
    "fullName": "أحمد محمد",
    "phone": "01012345678",
    "governorate": "الجيزة",
    "city": "6 أكتوبر",
    "street": "الحي السابع، شارع التحرير"
  },
  "deliveryLat": 29.9602,
  "deliveryLng": 30.9295
}
```

---

## 5. Digital Wallet (`/wallet`)

| Method | Endpoint | Auth | Request Body |
|---|---|---|---|
| `GET` | `/wallet/my-wallet` | Bearer | Returns `{ balance, currency: "EGP", transactions: [...] }`. |
| `POST` | `/wallet/deposit` | Bearer | `{ "amount": 500, "paymentMethod": "vodafone_cash", "reference": "VF-9910" }` |
| `POST` | `/wallet/withdraw` | Bearer | `{ "amount": 200, "paymentMethod": "instapay", "accountDetail": "user@instapay" }` (`400` if balance insufficient). |

---

## 6. AI Computer Vision & Virtual Try-On (`/ai`)

> **Image Upload Note:** Both `imageUrl` (HTTP link) and `imageBase64` (`data:image/jpeg;base64,...`, max payload **10 MB**) are supported directly from the mobile camera or gallery!

| Method | Endpoint | Auth | Request Body & Output |
|---|---|---|---|
| `POST` | `/ai/recognize-object` | Public | `{ "imageBase64": "data:image/jpeg;base64,...", "imageUrl?", "categoryHint?" }` → Returns ResNet-50 predicted class, confidence, `embeddingDim: 2048`, `inferenceTimeMs`, and `matchingProducts[]` from catalog. |
| `POST` | `/ai/check-duplicate` | Public / Seller | `{ "title": "تيشيرت بولو قطن مصري", "imageUrl?", "imageBase64?", "category?" }` → Returns `hasPotentialDuplicate`, `duplicates[]`, and Cosine Similarity scores. |
| `POST` | `/ai/virtual-tryon` | Public | `{ "productTitle", "productImage", "height": 178, "weight": 76, "skinTone": "wheat\|bronze\|fair\|dark", "fitPreference": "slim\|regular\|wide", "userPhotoBase64?" }` → Returns `recommendedSize`, `fitScore`, `bodyMetrics`, `skinToneHarmony`, and 3-piece `completeOutfitLook[]`. |
| `POST` | `/ai/product-insights` | Public | `{ "title", "category", "price", "material", "height?", "weight?", "skinTone?" }` → Egyptian cotton care, BMI fit advisor, and styling pairings. |
| `POST` | `/ai/market-assistant` | Public | `{ "query": "أعلى المنتجات طلباً في 6 أكتوبر؟", "storeName?", "city?" }` |
| `POST` | `/ai/generate-post` | Public | `{ "title", "price", "brandName", "category" }` → Generates ready social media ad copy. |
| `GET` | `/ai/model-metrics` | Public | Returns real empirical ResNet-50 Fashion-MNIST evaluation metrics (`82.33%` Accuracy, `97.00%` Top-3, `81.53%` Macro F1, `94.00%` Recall@5, `211.36 ms` CPU latency). |

---

## 7. Seller, Micro-Hub Collector, Driver & Admin Endpoints

### Seller (`/seller`)
- `GET /seller/metrics` *(Bearer)* — Revenue, active orders, and conversion KPIs.
- `GET /seller/products` *(Bearer)* — Seller's own product listings.
- `POST /seller/scrape-social` *(Seller/Admin)* — `{ "platform": "instagram\|facebook\|tiktok", "profileUrl": "...", "consentAgreed": true }`

### Micro-Hub Collector (`/hubs`)
- `GET /hubs` — Active neighborhood Micro-Hubs (6th of October, Giza, Menoufia).
- `GET /hubs/metrics` — Hub KPIs.
- `GET /hubs/collector/orders` — Orders awaiting consolidation.
- `POST /hubs/consolidate` *(Collector/Admin)* — `{ "packageId": "PKG-2026-01", "orderIds": ["..."], "targetZone": "المنوفية" }`
- `POST /hubs/assign-driver` *(Collector/Admin)* — `{ "packageId": "PKG-2026-01", "driverId": "..." }`

### Delivery Driver (`/driver`)
- `GET /driver/deliveries` — Assigned delivery packages & doorstep OTP targets.
- `GET /driver/metrics` — Driver earnings & delivery rate.
- `PUT /driver/location` *(Bearer)* — `{ "lat": 30.0444, "lng": 31.2357, "isOnline": true }`

### Super Admin (`/admin`) *(Bearer — `admin` role required)*
- `GET /admin/stats` & `GET /admin/analytics` (5 real-time MongoDB Aggregation Pipelines)
- `GET /admin/users`, `POST /admin/users`, `PUT /admin/users/:id`, `PATCH /admin/users/:id/status`, `DELETE /admin/users/:id`
- `GET /admin/orders`, `PUT /admin/orders/:id`, `DELETE /admin/orders/:id`
- `GET /admin/brands`, `POST /admin/brands`, `PATCH /admin/brands/:id/status`

---

## 8. Flutter (`Dio`) Ready-to-Use Client Snippet

```dart
import 'package:dio/dio.dart';

class AuraApiClient {
  static const String baseUrl = 'https://arab-aura.vercel.app/api';

  final Dio dio = Dio(
    BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 20),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    ),
  );

  void setAuthToken(String? token) {
    if (token != null && token.isNotEmpty) {
      dio.options.headers['Authorization'] = 'Bearer $token';
    } else {
      dio.options.headers.remove('Authorization');
    }
  }

  Future<Map<String, dynamic>> login(String email, String password, {String? fcmToken}) async {
    final res = await dio.post('/auth/login', data: {
      'email': email,
      'password': password,
      if (fcmToken != null) 'deviceToken': fcmToken,
      'deviceType': 'android',
    });
    final token = res.data['data']['token'] as String?;
    setAuthToken(token);
    return res.data['data'];
  }
}
```

---

## 9. How to Import into Postman (30 Seconds)
1. Open **Postman** → click **Import**.
2. Paste this direct URL:
   `https://raw.githubusercontent.com/Abdelrazik1012/arab-aura/main/arab-aura-backend/arab-aura-postman-collection.json`
3. Set collection variable `baseUrl` = `https://arab-aura.vercel.app/api`.
4. Run **Login** (`customer@aura.com` / `password123`) and copy the returned `token` into the `token` variable.

---

## 10. Account Role Detection & Admin Role-Play Guide

### A. How the App Distinguishes Account Types (`data.user.role`)
Every authentication response (`POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/google`, and `GET /api/auth/me`) returns an exact lowercase `role` string inside `data.user.role` (and inside the signed JWT payload):

```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": "67a1...",
      "name": "Ahmed Customer",
      "email": "customer@aura.com",
      "role": "customer",
      "walletBalance": 2500,
      "profileCompleted": true
    }
  }
}
```

There are **exactly 5 roles** in the database & RBAC middleware:

| `user.role` | Arabic Name | Mobile Home Screen / Permissions |
|---|---|---|
| `"customer"` | مستهلك / عميل | Marketplace Catalog, AI Visual Search, Virtual Try-On, Cart, Checkout, Order Tracking, Wallet |
| `"seller"` | تاجر / براند | Seller Dashboard, Products CRUD, AI Duplicate Check, Social Scraping, Order Prep, Wallet |
| `"collector"` | مسؤول تجميع (Hub) | Micro-Hub Dashboard, Incoming Orders, Batch Consolidation (`POST /hubs/consolidate`), Assign Driver |
| `"driver"` | كابتن توصيل | Assigned Deliveries, Live GPS (`PUT /driver/location`), Doorstep OTP Verification (`POST /orders/:id/verify-otp`), Wallet |
| `"admin"` | مدير النظام | Full Super Admin Dashboard, MongoDB Analytics, ResNet-50 Evaluation, User/Brand Approval + **Admin Role-Play** |

> **Account Status Check:** If an Admin suspends any user (`status: "suspended"`), `POST /api/auth/login` immediately rejects the login with **`403 Forbidden`** — handle `403` by showing an "Account Suspended" alert.

### B. Flutter Role-Based Router Example
```dart
String getHomeRouteForRole(String role) {
  switch (role.toLowerCase()) {
    case 'admin':
      return '/admin/dashboard';
    case 'seller':
      return '/seller/dashboard';
    case 'collector':
      return '/collector/dashboard';
    case 'driver':
      return '/driver/dashboard';
    case 'customer':
    default:
      return '/customer/home';
  }
}
```

### C. How Admin "Role-Play" (Role Switching) Works
- **Only users who logged in with `role == "admin"`** have access to Role-Play. Regular users (`customer`, `seller`, `collector`, `driver`) **never** see the role switcher.
- When an Admin signs in:
  1. Store a local flag: `isOriginalAdmin = true` alongside the Admin's `token`.
  2. The Backend RBAC middleware (`authorizeRoles`) **already grants `"admin"` tokens access** to Seller, Collector, Driver, and Customer endpoints — so the Admin can preview/test any role screen using the same Admin JWT (or switch into any role's UI view seamlessly).
  3. Show a floating Role Switcher bar **only when** `isOriginalAdmin == true` **and** the user is logged in (hide it completely on `/login`, `/register`, and `/landing`).
  4. **Mandatory Logout Rule:** When the Admin taps **Logout**, clear `token`, `user`, `role`, and **`isOriginalAdmin = false`** immediately so the floating role switcher disappears completely.

