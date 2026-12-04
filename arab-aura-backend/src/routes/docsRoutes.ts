// src/routes/docsRoutes.ts — Interactive OpenAPI 3.0.3 / Swagger Documentation
import { Router, Request, Response } from "express";

const router = Router();

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "3ARB AURA (عرب أورا) — Multi-Vendor Fashion & Smart Logistics REST API",
    version: "2.0.0",
    description:
      "Complete Graduation Project API: JWT + RBAC Auth, Gmail/WhatsApp OTP Recovery, ResNet-50 Object Recognition & 2048-d Cosine Similarity Duplicate Detection, Micro-Hub Batch Consolidation, Doorstep OTP Financial Settlement, and Super Admin MongoDB Aggregation Analytics.",
  },
  servers: [
    { url: "https://arab-aura.vercel.app/api", description: "Live Production Server (Vercel)" },
    { url: "http://localhost:8000/api", description: "Local Development / Docker Server" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  tags: [
    { name: "System", description: "Health check & API status" },
    { name: "Auth", description: "Registration, Login, Google Auth, Email/WhatsApp OTP Recovery & Profile" },
    { name: "Products", description: "Multi-vendor product catalog, categories & customer reviews" },
    { name: "Orders", description: "Order checkout, State Machine tracking & Doorstep OTP settlement" },
    { name: "Wallet", description: "Customer, Seller & Driver wallet balance and transactions" },
    { name: "Seller", description: "Seller KPIs, catalog & social media scraping" },
    { name: "Micro-Hubs", description: "Collector hub operations, batch consolidation & driver dispatch" },
    { name: "Driver", description: "Assigned deliveries, metrics & live GPS updates" },
    { name: "AI & Computer Vision", description: "ResNet-50 Object Recognition, Cosine Similarity Duplicate Detection & Virtual Try-On" },
    { name: "Super Admin", description: "Live KPIs, MongoDB Aggregation Analytics, User/Order/Brand Control" },
  ],
  paths: {
    "/health": {
      get: { tags: ["System"], summary: "System health check", responses: { "200": { description: "API is healthy" } } },
    },
    "/auth/register": {
      post: { tags: ["Auth"], summary: "Register new account (customer / seller / driver / collector)", responses: { "201": { description: "Account created with JWT" } } },
    },
    "/auth/login": {
      post: { tags: ["Auth"], summary: "Login with email or username", responses: { "200": { description: "Authenticated with JWT" }, "401": { description: "Invalid credentials" }, "403": { description: "Account suspended" } } },
    },
    "/auth/google": {
      post: { tags: ["Auth"], summary: "Sign in or register via Google (returns access + refresh tokens)", responses: { "200": { description: "Authenticated with JWT + refreshToken" } } },
    },
    "/auth/refresh-token": {
      post: { tags: ["Auth"], summary: "Rotate 30-day refreshToken to issue a new access token & refreshToken", responses: { "200": { description: "Fresh token pair issued" }, "401": { description: "Invalid, expired, or revoked refreshToken" } } },
    },
    "/auth/logout": {
      post: { tags: ["Auth"], security: [{ bearerAuth: [] }], summary: "Revoke active refreshToken and clear push deviceToken", responses: { "200": { description: "Logged out and refresh token revoked" } } },
    },
    "/auth/forgot-password": {
      post: { tags: ["Auth"], summary: "Request 6-digit OTP via Email (Gmail) or WhatsApp (verifies DB existence first)", responses: { "200": { description: "OTP generated & dispatched" }, "404": { description: "Account not found" } } },
    },
    "/auth/verify-otp": {
      post: { tags: ["Auth"], summary: "Verify 6-digit password reset OTP", responses: { "200": { description: "OTP verified" }, "400": { description: "Invalid or expired OTP" } } },
    },
    "/auth/reset-password": {
      post: { tags: ["Auth"], summary: "Reset password after OTP verification", responses: { "200": { description: "Password updated" } } },
    },
    "/auth/me": {
      get: { tags: ["Auth"], security: [{ bearerAuth: [] }], summary: "Get current authenticated user profile", responses: { "200": { description: "User profile" } } },
    },
    "/auth/profile": {
      put: { tags: ["Auth"], security: [{ bearerAuth: [] }], summary: "Update profile (name, avatar, phone, email, socialLinks, newPassword)", responses: { "200": { description: "Profile updated" } } },
    },
    "/products": {
      get: { tags: ["Products"], summary: "List products with filters, search & pagination (cached)", responses: { "200": { description: "Paginated products list" } } },
      post: { tags: ["Products"], security: [{ bearerAuth: [] }], summary: "Create product (Seller / Admin)", responses: { "201": { description: "Product created" } } },
    },
    "/products/categories": {
      get: { tags: ["Products"], summary: "List product categories", responses: { "200": { description: "Categories list" } } },
    },
    "/products/{id}": {
      get: { tags: ["Products"], summary: "Get product by MongoDB ID", responses: { "200": { description: "Product details" } } },
      put: { tags: ["Products"], security: [{ bearerAuth: [] }], summary: "Update product (Seller / Admin)", responses: { "200": { description: "Product updated" } } },
      delete: { tags: ["Products"], security: [{ bearerAuth: [] }], summary: "Delete product (Seller / Admin)", responses: { "200": { description: "Product deleted" } } },
    },
    "/products/{id}/reviews": {
      get: { tags: ["Products"], summary: "Get product reviews", responses: { "200": { description: "Reviews list" } } },
      post: { tags: ["Products"], security: [{ bearerAuth: [] }], summary: "Add customer review", responses: { "201": { description: "Review published" } } },
    },
    "/orders": {
      post: { tags: ["Orders"], summary: "Place order (Standard 35 EGP Micro-Hub or Express 60 EGP)", responses: { "201": { description: "Order created with 4-digit doorstep OTP" } } },
    },
    "/orders/my-orders": {
      get: { tags: ["Orders"], security: [{ bearerAuth: [] }], summary: "List current customer's orders", responses: { "200": { description: "Customer orders" } } },
    },
    "/orders/{id}": {
      get: { tags: ["Orders"], summary: "Track order by ID or orderNumber", responses: { "200": { description: "Order details" } } },
    },
    "/orders/{id}/status": {
      put: { tags: ["Orders"], summary: "Transition order status (enforces formal Order State Machine)", responses: { "200": { description: "Status updated" }, "400": { description: "Invalid state machine transition" } } },
    },
    "/orders/{id}/verify-otp": {
      post: { tags: ["Orders"], summary: "Verify 4-digit doorstep OTP, mark delivered & auto-settle Seller (92%) + Driver (+25 EGP) wallets", responses: { "200": { description: "Delivered & payouts settled" } } },
    },
    "/wallet/my-wallet": {
      get: { tags: ["Wallet"], security: [{ bearerAuth: [] }], summary: "Get wallet balance & transaction ledger", responses: { "200": { description: "Wallet data" } } },
    },
    "/wallet/deposit": {
      post: { tags: ["Wallet"], security: [{ bearerAuth: [] }], summary: "Deposit funds to wallet", responses: { "200": { description: "Deposit recorded" } } },
    },
    "/wallet/withdraw": {
      post: { tags: ["Wallet"], security: [{ bearerAuth: [] }], summary: "Withdraw funds from wallet (balance validated)", responses: { "200": { description: "Withdrawal recorded" } } },
    },
    "/seller/metrics": {
      get: { tags: ["Seller"], security: [{ bearerAuth: [] }], summary: "Get Seller revenue & order KPIs", responses: { "200": { description: "Seller metrics" } } },
    },
    "/seller/products": {
      get: { tags: ["Seller"], security: [{ bearerAuth: [] }], summary: "List Seller's products", responses: { "200": { description: "Seller catalog" } } },
    },
    "/seller/scrape-social": {
      post: { tags: ["Seller"], security: [{ bearerAuth: [] }], summary: "Import catalog products from Instagram/Facebook/TikTok", responses: { "200": { description: "Scraped items" } } },
    },
    "/hubs": {
      get: { tags: ["Micro-Hubs"], summary: "List active neighborhood Micro-Hubs", responses: { "200": { description: "Active hubs" } } },
    },
    "/hubs/metrics": {
      get: { tags: ["Micro-Hubs"], summary: "Collector Micro-Hub performance metrics", responses: { "200": { description: "Hub KPIs" } } },
    },
    "/hubs/collector/orders": {
      get: { tags: ["Micro-Hubs"], summary: "List orders routed to Micro-Hubs", responses: { "200": { description: "Hub orders" } } },
    },
    "/hubs/consolidate": {
      post: { tags: ["Micro-Hubs"], security: [{ bearerAuth: [] }], summary: "Consolidate multiple orders into a smart batch package", responses: { "200": { description: "Package consolidated" } } },
    },
    "/hubs/assign-driver": {
      post: { tags: ["Micro-Hubs"], security: [{ bearerAuth: [] }], summary: "Assign delivery captain to a consolidated package", responses: { "200": { description: "Driver assigned" } } },
    },
    "/driver/deliveries": {
      get: { tags: ["Driver"], summary: "Get deliveries assigned to driver", responses: { "200": { description: "Assigned deliveries" } } },
    },
    "/driver/metrics": {
      get: { tags: ["Driver"], summary: "Get driver earnings & performance metrics", responses: { "200": { description: "Driver metrics" } } },
    },
    "/driver/location": {
      put: { tags: ["Driver"], security: [{ bearerAuth: [] }], summary: "Update driver live GPS coordinates", responses: { "200": { description: "Location updated" } } },
    },
    "/ai/model-metrics": {
      get: { tags: ["AI & Computer Vision"], summary: "Empirical ResNet-50 Transfer Learning evaluation metrics (Accuracy, Macro P/R/F1, Confusion Matrix, Latency & Cosine Retrieval)", responses: { "200": { description: "ResNet-50 evaluation report" } } },
    },
    "/ai/recognize-object": {
      post: { tags: ["AI & Computer Vision"], summary: "Classify uploaded fashion image via ResNet-50 (Python microservice + catalog matcher) & log ObjectRecognition", responses: { "200": { description: "Recognized class, confidence, latency & matching catalog items" } } },
    },
    "/ai/check-duplicate": {
      post: { tags: ["AI & Computer Vision"], summary: "Detect duplicate & similar products via 2048-d ResNet-50 embeddings & Cosine Similarity", responses: { "200": { description: "Cosine similarity matches & duplicate alert" } } },
    },
    "/ai/virtual-tryon": {
      post: { tags: ["AI & Computer Vision"], summary: "AI Virtual Try-On Studio (BMI size advisor, skin tone harmony & 3-piece outfit bundle)", responses: { "200": { description: "Virtual try-on report" } } },
    },
    "/ai/product-insights": {
      post: { tags: ["AI & Computer Vision"], summary: "AI sizing, Egyptian cotton care & market trend insights", responses: { "200": { description: "Product insights" } } },
    },
    "/ai/market-assistant": {
      post: { tags: ["AI & Computer Vision"], summary: "AI Market Trends Assistant for Sellers (Gemini + local domain engine)", responses: { "200": { description: "Assistant reply" } } },
    },
    "/ai/generate-post": {
      post: { tags: ["AI & Computer Vision"], summary: "Generate social media marketing copy for a product", responses: { "200": { description: "Marketing post generated" } } },
    },
    "/admin/stats": {
      get: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Live platform KPIs from MongoDB", responses: { "200": { description: "Platform stats" } } },
    },
    "/admin/analytics": {
      get: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "MongoDB Aggregation Pipelines (orders by status, governorate demand, top brands, AI Vision telemetry)", responses: { "200": { description: "Live aggregation analytics" } } },
    },
    "/admin/users": {
      get: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "List all platform users", responses: { "200": { description: "Users list" } } },
      post: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Create user from Admin panel", responses: { "201": { description: "User created" } } },
    },
    "/admin/users/{id}": {
      patch: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Update user role or suspend/activate account", responses: { "200": { description: "User updated" } } },
      delete: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Delete user account", responses: { "200": { description: "User deleted" } } },
    },
    "/admin/orders": {
      get: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "List all platform orders", responses: { "200": { description: "Orders list" } } },
    },
    "/admin/orders/{id}": {
      put: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Update order details or status", responses: { "200": { description: "Order updated" } } },
      delete: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Delete order", responses: { "200": { description: "Order deleted" } } },
    },
    "/admin/brands": {
      get: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "List all merchant brand contracts", responses: { "200": { description: "Brands list" } } },
      post: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Create merchant brand contract", responses: { "201": { description: "Contract created" } } },
    },
    "/admin/brands/{id}/status": {
      patch: { tags: ["Super Admin"], security: [{ bearerAuth: [] }], summary: "Approve or terminate brand contract", responses: { "200": { description: "Brand status updated" } } },
    },
  },
};

router.get("/openapi.json", (_req: Request, res: Response) => {
  res.json(openApiSpec);
});

router.get("/docs", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>3ARB AURA API — Interactive Swagger Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css" />
  <style>
    body { margin: 0; background: #0f172a; }
    .swagger-ui .topbar { background: #1e293b; border-bottom: 1px solid #334155; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function() {
      SwaggerUIBundle({
        url: '/api/openapi.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis],
        layout: 'BaseLayout',
        deepLinking: true
      });
    };
  </script>
</body>
</html>`);
});

export default router;
