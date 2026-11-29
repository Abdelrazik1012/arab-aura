# Arab Aura (3ARB AURA) — Graduation Project Book Alignment Guide

This document maps every technical requirement in the graduation project book (*AI-Driven Object Recognition and Smart Logistics for Multi-Vendor Platforms*) directly to its actual implementation in this repository.

---

## 1. AI / Computer Vision Architecture (`arab-aura-ai-service/`)
Matches **Book Section 3.4.2 & Chapter 4 (Figures 4.5, 4.7, 4.8)**:
- **Libraries (`arab-aura-ai-service/requirements.txt`):** `PyTorch (torch)`, `Torchvision`, `FastAPI`, `Uvicorn`, `Pillow`, `NumPy`, `Scikit-learn`, `Pydantic`.
- **Model (`arab-aura-ai-service/app/model.py`):**
  - **Backbone:** `torchvision.models.resnet50(weights=ResNet50_Weights.IMAGENET1K_V2)` (Transfer Learning pre-trained on ImageNet).
  - **Fine-Tuning Strategy:** Early blocks (`layer1`, `layer2`) frozen; high-level semantic blocks (`layer3`, `layer4`) + custom classification head (`Linear(2048 -> 512) -> BatchNorm1d -> ReLU -> Dropout(0.3) -> Linear(512 -> num_classes)`) fine-tuned.
  - **Embeddings & Duplicate Detection:** Extracts **2048-dimensional L2-normalized feature embeddings** from the penultimate `avgpool` layer and computes **Cosine Similarity** (`POST /api/v1/similarity` & `POST /api/ai/check-duplicate`) to detect duplicate or visually similar products (threshold `>= 0.92`).
- **Reproducible Training & Evaluation (`arab-aura-ai-service/app/train.py`):**
  - Supports **DeepFashion** (`--dataset deepfashion --data-dir ./data/deepfashion`) and **Fashion-MNIST** (`--dataset fashion_mnist`, 60,000 train + 10,000 test images across 10 fashion classes, converted to `224x224` 3-channel RGB).
  - Hyperparameters: `AdamW (lr=1e-4, weight_decay=1e-4)`, `CosineAnnealingLR`, `CrossEntropyLoss(label_smoothing=0.1)`, `batch_size=32`, `epochs=10`, ImageNet mean/std normalization + `RandomHorizontalFlip` + `ColorJitter`.
  - Outputs verified metrics to `artifacts/eval_metrics.json`: **Accuracy, Macro Precision, Macro Recall, Macro F1-Score, and Average Inference Latency (ms/image)**.
- **Graceful Cloud Integration:** Node.js (`arab-aura-backend/src/controllers/aiController.ts`) calls `AI_SERVICE_URL` (`http://ai-service:8001` in `docker-compose.yml`) first and seamlessly falls back to its built-in Node.js catalog classifier & token cosine similarity when deployed on Vercel Serverless without a GPU container.

---

## 2. Node.js REST API & Request Pipeline (`arab-aura-backend/`)
Matches **Book Section 3.4.4 (Functional Requirements) & Section 4.4–4.8**:
- **Middleware Pipeline (`src/server.ts`):** `securityHeaders` → `globalRateLimiter` → `cors` → `express.json (10MB)` → `requestLogger` → Route-level (`authRateLimiter` / `aiRateLimiter` / `authenticate` JWT / `authorizeRoles` RBAC / `cacheResponse`) → Controller → Centralized `errorHandler`.
- **Total Endpoints:** **56 REST Endpoints** documented in `arab-aura-backend/arab-aura-postman-collection.json`:
  1. **Auth & Recovery (`/api/auth/*`):** Register (bcrypt + auto-brand creation for sellers), Login (JWT + suspension check), Google Auth, Forgot/Verify/Reset Password (DB existence check + 6-digit OTP persisted in MongoDB + Gmail Nodemailer / WhatsApp deep link), Profile CRUD (Name, Avatar, Password, Social Links).
  2. **Products & Reviews (`/api/products/*`):** Paginated & cached catalog, Seller/Admin CRUD with cache invalidation, Reviews.
  3. **Orders & Doorstep OTP (`/api/orders/*`):** Order creation (Standard 35 EGP Micro-Hub / Express 60 EGP, Wallet deduction, 4-digit OTP generation), Status progression, and OTP Delivery Verification with automatic revenue settlement (**92% to Seller wallet, 8% platform fee, +25 EGP delivery fee to Driver wallet**).
  4. **Micro-Hub Logistics (`/api/hubs/*`):** Active hubs, Collector orders, Batch Consolidation (`POST /api/hubs/consolidate`), Driver Assignment (`POST /api/hubs/assign-driver`).
  5. **AI Engine (`/api/ai/*`):** `recognize-object` (ResNet-50), `check-duplicate` (Cosine Similarity), `virtual-tryon`, `product-insights`, `market-assistant`, `generate-post`.
  6. **Super Admin Control (`/api/admin/*`):** Live KPIs (`GET /admin/stats`), User Management (`CRUD` + Suspend/Activate), Platform Orders, Brand Contract Approvals.

---

## 3. Frontend Visual Search & Role Dashboards (`arab-aura-frontend/`)
- **Customer Visual Search (`CustomerProductsPage.tsx`):** Camera button in the search bar opens the AI Object Recognition modal connected to `POST /api/ai/recognize-object`, showing detected class, confidence, ResNet-50 architecture badge, latency, and one-click catalog filtering.
- **Full 5-Role Platform:** Customer, Seller, Collector (Micro-Hub), Driver (GPS + Doorstep OTP), and Super Admin (with Admin Profile `/admin/profile` and strict Admin Mode logout isolation).

---

## 4. Measured Benchmarks, Empirical ResNet-50 Evaluation & Automated Test Coverage
- **Empirical PyTorch ResNet-50 (`IMAGENET1K_V2`) Evaluation on Official Fashion-MNIST (`arab-aura-ai-service/artifacts/eval_metrics.json`):**
  - **Test Accuracy (300 unseen stratified test images):** **82.33%** (**Top-3 Accuracy: 97.00%**)
  - **Macro Precision / Recall / F1-Score:** **81.90%** / **82.33%** / **81.53%**
  - **2048-d Cosine Similarity Visual Retrieval:** Intra-class **0.7375** vs Inter-class **0.5996** (**+0.1378 margin**), **Recall@5 = 94.00%**
  - **CPU Single-Image Inference Latency (224×224 RGB):** **211.36 ms** mean (**197.78 ms** median)
  - **Generated Artifacts:** `confusion_matrix.png`, `learning_curves.png`, `eval_metrics.json`, `resnet50_fashion_head.pt` (served live via `GET /api/ai/model-metrics` and displayed in `AdminDashboardScreen.tsx`).
- **Automated Tests (68/68 Passing):**
  - Backend (Vitest): **43/43 passing** (RBAC, Order State Machine, AI Pipeline & Model Metrics, Auth & Wallet, Collector Hub, Order Lifecycle, Social Scraping, Admin Management, OpenAPI Spec).
  - Frontend (Vitest + RTL): **20/20 passing** (Cart & Checkout, User Isolation, Theme/Dark Mode, RTL/LTR Language, AI Service, Admin Session & Profile).
  - AI Microservice (Python `unittest`): **5/5 passing** (Cosine Similarity math, 2048-d L2-normalized embeddings, Duplicate Detection, Polo vs Shirt classification, Empirical `eval_metrics.json` validation).
- **Live Vercel Production API Latency:**
  - `POST /api/ai/product-insights`: ~392 ms
  - `POST /api/ai/virtual-tryon`: ~396 ms
  - `POST /api/ai/recognize-object`: ~624 ms (including MongoDB catalog match + `ObjectRecognition` DB log)
  - `GET /api/products/categories`: ~389 ms
  - `GET /api/hubs`: ~537 ms
  - `GET /api/products?limit=20`: ~996 ms (warm) / ~2.19 s (Serverless cold start)

---

## 5. Running the Full 3-Service Stack Locally (Docker)
```bash
docker compose up --build
# Frontend:   http://localhost:5173
# Backend:    http://localhost:8000/api/health
# AI Service: http://localhost:8001/health
```
