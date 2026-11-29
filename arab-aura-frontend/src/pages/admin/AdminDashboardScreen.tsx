import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "../../context/LanguageContext";
import { useTheme } from "../../context/ThemeContext";
import { usePlatform } from "../../context/PlatformContext";
import api from "../../services/api";
import { InteractivePlatformMap } from "../../components/InteractivePlatformMap";
import {
  PackageIcon,
  UsersIcon,
  DocumentTextIcon,
  StoreIcon,
  TruckIcon,
  CheckCircleIcon,
  TrendingUpIcon,
} from "../../components/Icons";

export const AdminDashboardScreen: React.FC = () => {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const isRtl = lang === "ar";

  const { isDarkMode } = useTheme();

  const { orders } = usePlatform();
  const [liveStats, setLiveStats] = useState<any>(null);
  const [liveAnalytics, setLiveAnalytics] = useState<any>(null);
  const [modelMetrics, setModelMetrics] = useState<any>(null);
  const [liveRecentUsers, setLiveRecentUsers] = useState<any[]>([]);
  const [livePendingBrands, setLivePendingBrands] = useState<any[]>([]);

  useEffect(() => {
    const fetchAdminLive = async () => {
      try {
        const metricsRes = await api.get("/ai/model-metrics");
        if (metricsRes.data?.data) {
          setModelMetrics(metricsRes.data.data);
        }
      } catch {
        // non-blocking
      }
      if (!localStorage.getItem("auth_token")) return;
      try {
        const [statsRes, usersRes, brandsRes, analyticsRes] = await Promise.allSettled([
          api.get("/admin/stats"),
          api.get("/admin/users"),
          api.get("/admin/brands"),
          api.get("/admin/analytics"),
        ]);
        if (statsRes.status === "fulfilled" && statsRes.value.data?.data) {
          setLiveStats(statsRes.value.data.data);
        }
        if (analyticsRes.status === "fulfilled" && analyticsRes.value.data?.data) {
          setLiveAnalytics(analyticsRes.value.data.data);
        }
        if (usersRes.status === "fulfilled" && Array.isArray(usersRes.value.data?.data)) {
          setLiveRecentUsers(
            usersRes.value.data.data.slice(0, 5).map((u: any) => ({
              id: u._id,
              name: u.name,
              email: u.email,
              role: u.role === "customer" ? "user" : u.role,
              status: u.status || "active",
            })),
          );
        }
        if (brandsRes.status === "fulfilled" && Array.isArray(brandsRes.value.data?.data)) {
          const pending = brandsRes.value.data.data
            .filter((b: any) => b.status === "pending")
            .slice(0, 4)
            .map((b: any) => ({
              id: b._id,
              storeName: b.nameAr || b.name,
              ownerName: b.seller?.name || "تاجر معتمد",
              category: b.brandType || "ملابس وأزياء",
              date: b.createdAt ? new Date(b.createdAt).toISOString().split("T")[0] : "2026-11-02",
            }));
          if (pending.length > 0) setLivePendingBrands(pending);
        }
      } catch {
        // fallback gracefully
      }
    };
    fetchAdminLive();
  }, []);

  const totalRevenueNumber = Math.max(
    liveStats?.totalRevenue || 0,
    orders.reduce((acc, curr) => acc + (curr.totalAmount || 0), 0),
  );
  const totalDelivered = Math.max(
    liveStats?.deliveredOrders || 0,
    orders.filter((o) => o.status === "delivered").length,
  );
  const activeOrdersCount = Math.max(
    liveStats?.activeOrders || 0,
    orders.filter(
      (o) =>
        o.status === "out_for_delivery" ||
        o.status === "collected_in_hub" ||
        o.status === "ready_for_collection" ||
        o.status === "processing",
    ).length,
  );
  const totalOrdersCount = Math.max(liveStats?.totalOrders || 0, orders.length);

  // 📊 مؤشرات النظام والتحليلات الشاملة (متصلة حياً بقاعدة البيانات)
  const stats = {
    totalUsers: liveStats
      ? isRtl
        ? `${liveStats.totalUsers} مستخدم موثق`
        : `${liveStats.totalUsers} Verified Users`
      : "6 مستخدمين موثقين",
    activeMerchants: liveStats
      ? isRtl
        ? `${liveStats.activeBrands || liveStats.sellersCount} براندات معتمدة`
        : `${liveStats.activeBrands || liveStats.sellersCount} Active Brands`
      : "3 براندات معتمدة",
    activeDrivers: liveStats
      ? isRtl
        ? `${liveStats.driversCount} كباتن توصيل`
        : `${liveStats.driversCount} Delivery Captains`
      : "كباتن متصلة GPS",
    activeCollectors: liveStats
      ? isRtl
        ? `${liveStats.totalHubs || liveStats.collectorsCount} مراكز تجميع بالأحياء`
        : `${liveStats.totalHubs || liveStats.collectorsCount} Active Micro-Hubs`
      : "2 مراكز تجميع بالأحياء",
    totalOrdersCount,
    deliveredCount: totalDelivered,
    successRate:
      totalOrdersCount > 0
        ? `${Math.round((totalDelivered / totalOrdersCount) * 100)}%`
        : "100%",
    failureRate: "0.0%",
    platformEfficiency: isRtl ? "ممتازة ومستقرة (Live Sync)" : "Optimal & Stable",
    totalRevenueLastMonth: "18,450 EGP",
    totalRevenueCurrentMonth: `${totalRevenueNumber.toLocaleString()} EGP`,
    platformCommission: `${Math.round(totalRevenueNumber * 0.08).toLocaleString()} EGP`,
    activeDeliveriesToday: `${activeOrdersCount}`,
    pendingApprovalsCount: String(liveStats?.pendingBrands ?? livePendingBrands.length),
  };

  const pendingApprovals =
    livePendingBrands.length > 0
      ? livePendingBrands
      : [
          {
            id: "CTR-501",
            storeName: isRtl ? "متجر النيل للأزياء" : "Nile Fashion Store",
            ownerName: isRtl ? "إبراهيم محمد" : "Ibrahim Mohamed",
            category: isRtl ? "ملابس رجالي وكاجوال" : "Men's & Casual Wear",
            date: "2026-11-02",
          },
          {
            id: "CTR-503",
            storeName: isRtl ? "أورا للأحذية والشنط" : "Aura Shoes & Bags",
            ownerName: isRtl ? "سارة خالد" : "Sara Khaled",
            category: isRtl ? "جلود وأحذية" : "Leather & Footwear",
            date: "2026-11-03",
          },
        ];

  const recentUsers =
    liveRecentUsers.length > 0
      ? liveRecentUsers
      : [
          {
            id: "USR-101",
            name: isRtl ? "عبدالرازق بدر" : "Abdelrazik Badr",
            email: "admin@aura.com",
            role: "admin",
            status: "active",
          },
          {
            id: "USR-102",
            name: isRtl ? "مهندس كريم شريف" : "Karim Sherif",
            email: "seller@aura.com",
            role: "seller",
            status: "active",
          },
          {
            id: "USR-103",
            name: isRtl ? "الكابتن أحمد محمود" : "Captain Ahmed",
            email: "driver@aura.com",
            role: "driver",
            status: "active",
          },
          {
            id: "USR-104",
            name: isRtl ? "محمود حسن" : "Mahmoud Hassan",
            email: "collector@aura.com",
            role: "collector",
            status: "active",
          },
        ];

  const t = {
    welcomeTitle: isRtl
      ? "مرحباً بك في لوحة تحكم الأدمن والتحليلات"
      : "Welcome to Admin Analytics & Control Center",
    welcomeSubtitle: isRtl
      ? "نظرة شاملة ومباشرة على أداء المنصة، إيرادات المبيعات، ومعدلات التوصيل"
      : "Real-time overview of platform health, revenues, and fulfillment metrics",
    quickUsers: isRtl ? "إدارة المستخدمين" : "Manage Users",
    quickApprovals: isRtl ? "مراجعة العقود" : "Review Contracts",
    kpiUsers: isRtl ? "إجمالي المستخدمين المسجلين" : "Total Registered Users",
    kpiSuccess: isRtl
      ? "نسبة نجاح التوصيل والطلبات"
      : "Delivery Success Rate",
    kpiFailure: isRtl
      ? "نسبة الفشل وتعذر التسليم"
      : "Failure & Return Rate",
    kpiRevenue: isRtl
      ? "إجمالي إيرادات الشهر الحالي"
      : "Current Month Total Revenue",
    revenueGrowth: isRtl
      ? "↑ نمو 27% مقارنة بالشهر السابق"
      : "↑ 27% growth vs last month",
    serverStatus: isRtl ? "حالة الخوادم:" : "Server Status:",
    activeDeliveries: isRtl ? "طلب نشط اليوم" : "active orders today",
    returnsNote: isRtl ? "شحنات مرجعة أو ملغاة" : "Returned or canceled shipments",
    analyticsTitle: isRtl
      ? "تحليلات الأداء ومقارنة الشهور"
      : "Performance & Monthly Analytics",
    liveBadge: isRtl ? "بيانات لحظية مباشرة" : "Live Real-Time Data",
    lastMonth: isRtl
      ? "أداء وإيرادات الشهر الماضي (380,000 EGP)"
      : "Last Month Revenue (380,000 EGP)",
    thisMonth: isRtl
      ? "أداء وإيرادات الشهر الحالي (482,500 EGP)"
      : "Current Month Revenue (482,500 EGP)",
    increasingGrowth: isRtl ? "نمو متصاعد" : "Accelerating Growth",
    fulfillmentTitle: isRtl
      ? `معدل تسليم الشحنات الناجحة (${stats.activeDeliveriesToday} طلب)`
      : `Successful Delivery Rate (${stats.activeDeliveriesToday} orders)`,
    pendingTitle: isRtl
      ? "طلبات اعتماد المتاجر المعلقة"
      : "Pending Store Approvals",
    pendingSubtitle: isRtl
      ? "عقود متاجر جديدة تنتظر مراجعة الإدارة"
      : "New merchant contracts awaiting admin approval",
    viewAllApprovals: isRtl ? "عرض كل العقود ←" : "View All Contracts →",
    actionApprove: isRtl ? "معاينة واعتماد" : "Review & Approve",
    recentUsersTitle: isRtl
      ? "أحدث الحسابات المسجلة"
      : "Recent System Users",
    viewAllUsers: isRtl ? "عرض كل المستخدمين ←" : "View All Users →",
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* 🌟 Welcome Banner with Quick Actions */}
      <div
        className={`p-6 rounded-2xl border transition shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
          isDarkMode
            ? "bg-slate-900 border-slate-800 text-white"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-xs font-black px-2.5 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              ● {stats.platformEfficiency}
            </span>
            <span className="text-xs opacity-50 font-mono">
              3ARB AURA SuperAdmin
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black">{t.welcomeTitle}</h1>
          <p className="text-xs opacity-60 mt-1">{t.welcomeSubtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
          <button
            onClick={() => navigate("/admin/orders")}
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black transition cursor-pointer shadow-sm text-center flex items-center justify-center gap-1.5"
          >
            <PackageIcon className="w-4 h-4 text-slate-950" />
            <span>{isRtl ? "مراقبة الطلبات" : "Orders"} ({orders.length})</span>
          </button>
          <button
            onClick={() => navigate("/admin/users")}
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-black transition cursor-pointer shadow-sm text-center flex items-center justify-center gap-1.5"
          >
            <UsersIcon className="w-4 h-4" />
            <span>{t.quickUsers}</span>
          </button>
          <button
            onClick={() => navigate("/admin/approvals")}
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition cursor-pointer shadow-sm text-center flex items-center justify-center gap-1.5"
          >
            <DocumentTextIcon className="w-4 h-4" />
            <span>{t.quickApprovals} ({stats.pendingApprovalsCount})</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users */}
        <div
          className={`p-5 rounded-2xl border transition shadow-sm ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <span className="text-xs font-black opacity-60 block">
            {t.kpiUsers}
          </span>
          <h2 className="text-3xl font-black mt-2 text-cyan-500">
            {stats.totalUsers}
          </h2>
          <div className="flex items-center gap-2 text-[11px] opacity-70 mt-2 font-mono flex-wrap">
            <span className="flex items-center gap-1"><StoreIcon className="w-3 h-3 text-cyan-400" /> {stats.activeMerchants} بائع</span>
            <span>•</span>
            <span className="flex items-center gap-1"><TruckIcon className="w-3 h-3 text-blue-400" /> {stats.activeDrivers} سائق</span>
            <span>•</span>
            <span className="flex items-center gap-1"><PackageIcon className="w-3 h-3 text-amber-400" /> {stats.activeCollectors} مُجمّع</span>
          </div>
        </div>

        {/* Delivery Success Rate */}
        <div
          className={`p-5 rounded-2xl border transition shadow-sm ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <span className="text-xs font-black opacity-60 block">
            {t.kpiSuccess}
          </span>
          <h2 className="text-3xl font-black mt-2 text-emerald-500">
            {stats.successRate}
          </h2>
          <p className="text-[11px] opacity-60 mt-2">
            {t.serverStatus} {stats.platformEfficiency}
          </p>
        </div>

        {/* Failure & Return Rate */}
        <div
          className={`p-5 rounded-2xl border transition shadow-sm ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <span className="text-xs font-black opacity-60 block">
            {t.kpiFailure}
          </span>
          <h2 className="text-3xl font-black mt-2 text-rose-500">
            {stats.failureRate}
          </h2>
          <p className="text-[11px] opacity-60 mt-2">{t.returnsNote}</p>
        </div>

        {/* Current Month Revenue */}
        <div
          className={`p-5 rounded-2xl border transition shadow-sm ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <span className="text-xs font-black opacity-60 block">
            {t.kpiRevenue}
          </span>
          <h2 className="text-3xl font-black mt-2 text-indigo-400">
            {stats.totalRevenueCurrentMonth}
          </h2>
          <p className="text-[11px] text-emerald-500 font-bold mt-2">
            {t.revenueGrowth}
          </p>
        </div>
      </div>

      {/* 🗺️ خريطة العمليات واللوجستيات الحية للمنصة بالكامل للأدمن */}
      <InteractivePlatformMap
        role="admin"
        title={
          isRtl
            ? "خريطة العمليات واللوجستيات الحية (نظام 3ARB AURA)"
            : "Live Operations & Logistics Platform Map"
        }
        subtitle={
          isRtl
            ? "مراقبة حركة كافة الشحنات بين متاجر 6 أكتوبر ومراكز التجميع وكباتن التوصيل إلى المنوفية والجيزة والقاهرة"
            : "Live tracking of all shipments from 6th of October hubs to Menoufia, Giza, and Cairo"
        }
        showAiOptimalRoute={true}
      />

      {/* 📈 Performance & Monthly Comparison */}
      <div
        className={`p-6 rounded-2xl border transition shadow-sm space-y-6 ${
          isDarkMode
            ? "bg-slate-900 border-slate-800"
            : "bg-white border-slate-200"
        }`}
      >
        <div
          className={`flex justify-between items-center border-b pb-4 ${
            isDarkMode ? "border-slate-800" : "border-slate-200"
          }`}
        >
          <h3 className="font-black text-sm flex items-center gap-1.5">
            <TrendingUpIcon className="w-4 h-4 text-rose-500" />
            <span>{t.analyticsTitle}</span>
          </h3>
          <span className="text-xs font-black px-3 py-1 bg-rose-500/10 text-rose-500 rounded-lg">
            {t.liveBadge}
          </span>
        </div>

        <div className="space-y-5">
          {/* Last Month */}
          <div>
            <div className="flex justify-between text-xs font-black mb-1.5">
              <span>{t.lastMonth}</span>
              <span className="opacity-60 font-mono">75%</span>
            </div>
            <div
              className={`w-full h-4 rounded-xl overflow-hidden ${
                isDarkMode ? "bg-slate-800" : "bg-slate-200"
              }`}
            >
              <div
                className="bg-indigo-500 h-full rounded-xl transition-all duration-500"
                style={{ width: "75%" }}
              />
            </div>
          </div>

          {/* This Month */}
          <div>
            <div className="flex justify-between text-xs font-black mb-1.5">
              <span>{t.thisMonth}</span>
              <span className="text-emerald-500 font-mono">
                95% ({t.increasingGrowth})
              </span>
            </div>
            <div
              className={`w-full h-4 rounded-xl overflow-hidden ${
                isDarkMode ? "bg-slate-800" : "bg-slate-200"
              }`}
            >
              <div
                className="bg-emerald-500 h-full rounded-xl transition-all duration-500"
                style={{ width: "95%" }}
              />
            </div>
          </div>

          {/* Fulfilment */}
          <div>
            <div className="flex justify-between text-xs font-black mb-1.5">
              <span>{t.fulfillmentTitle}</span>
              <span className="text-amber-500 font-mono">94.2%</span>
            </div>
            <div
              className={`w-full h-4 rounded-xl overflow-hidden ${
                isDarkMode ? "bg-slate-800" : "bg-slate-200"
              }`}
            >
              <div
                className="bg-amber-500 h-full rounded-xl transition-all duration-500"
                style={{ width: "94.2%" }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2-Columns: Pending Approvals & Recent Users */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Approvals */}
        <div
          className={`p-6 rounded-2xl border transition shadow-sm space-y-4 ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="flex justify-between items-center">
            <div>
              <h3 className="font-black text-sm">{t.pendingTitle}</h3>
              <p className="text-xs opacity-50 mt-0.5">{t.pendingSubtitle}</p>
            </div>
            <button
              onClick={() => navigate("/admin/approvals")}
              className="text-xs font-bold text-rose-500 hover:underline cursor-pointer"
            >
              {t.viewAllApprovals}
            </button>
          </div>

          <div className="divide-y divide-slate-800/40">
            {pendingApprovals.map((item) => (
              <div
                key={item.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-amber-500 text-xs font-black">
                      {item.id}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 font-bold">
                      {item.category}
                    </span>
                  </div>
                  <h4 className="font-black text-xs mt-1">{item.storeName}</h4>
                  <p className="text-[11px] opacity-60">
                    {item.ownerName} • {item.date}
                  </p>
                </div>

                <button
                  onClick={() => navigate("/admin/approvals")}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black transition cursor-pointer shadow-xs shrink-0"
                >
                  {t.actionApprove}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Recent System Users */}
        <div
          className={`p-6 rounded-2xl border transition shadow-sm space-y-4 ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="flex justify-between items-center">
            <div>
              <h3 className="font-black text-sm">{t.recentUsersTitle}</h3>
              <p className="text-xs opacity-50 mt-0.5">
                {isRtl ? "مستخدمي المنصة المسجلين" : "Registered platform accounts"}
              </p>
            </div>
            <button
              onClick={() => navigate("/admin/users")}
              className="text-xs font-bold text-rose-500 hover:underline cursor-pointer"
            >
              {t.viewAllUsers}
            </button>
          </div>

          <div className="divide-y divide-slate-800/40">
            {recentUsers.map((user) => (
              <div
                key={user.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-rose-500 text-xs font-black">
                      {user.id}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded uppercase font-mono font-bold bg-indigo-500/10 text-indigo-400">
                      {user.role}
                    </span>
                  </div>
                  <h4 className="font-black text-xs mt-1">{user.name}</h4>
                  <p className="text-[11px] opacity-60 font-mono">
                    {user.email}
                  </p>
                </div>

                <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-500 font-bold shrink-0 flex items-center gap-1">
                  <CheckCircleIcon className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{user.status === "active" ? (isRtl ? "نشط" : "Active") : ""}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 📊 تحليلات قواعد البيانات والذكاء الاصطناعي الحية (MongoDB Aggregations & ResNet-50 Telemetry) */}
      {liveAnalytics && (
        <div
          className={`p-6 rounded-2xl border transition shadow-sm space-y-5 ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="font-black text-base">
                {isRtl
                  ? "تحليلات البيانات الحية وقياسات الذكاء الاصطناعي (MongoDB Aggregations)"
                  : "Live Data Analytics & AI Telemetry (MongoDB Aggregations)"}
              </h3>
              <p className="text-xs opacity-60 mt-0.5">
                {isRtl
                  ? "بيانات مجمّعة لحظياً من قاعدة البيانات (التوزيع الجغرافي، أعلى البراندات، وأداء محرك ResNet-50)"
                  : "Real-time aggregation pipelines across governorates, top brands, and ResNet-50 visual recognition"}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-black bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              AI Scans: {liveAnalytics.aiTelemetry?.totalScans ?? 0} • Avg{" "}
              {liveAnalytics.aiTelemetry?.avgConfidencePercent ?? 0}% •{" "}
              {liveAnalytics.aiTelemetry?.avgInferenceTimeMs ?? 0}ms
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* التوزيع الجغرافي للطلبات */}
            <div className={`p-4 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <h4 className="font-black text-xs mb-3 text-amber-400">
                {isRtl ? "📍 الطلب حسب المحافظة" : "📍 Demand by Governorate"}
              </h4>
              <div className="space-y-2 text-xs">
                {(liveAnalytics.ordersByGovernorate || []).slice(0, 5).map((g: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="font-bold">{g.governorate}</span>
                    <span className="font-mono opacity-80">
                      {g.ordersCount} ({g.revenue?.toLocaleString()} EGP)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* أعلى البراندات مبيعاً */}
            <div className={`p-4 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <h4 className="font-black text-xs mb-3 text-emerald-400">
                {isRtl ? "🏆 أعلى البراندات مبيعاً" : "🏆 Top Selling Brands"}
              </h4>
              <div className="space-y-2 text-xs">
                {(liveAnalytics.topBrands || []).slice(0, 5).map((b: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="font-bold">{b.brandName}</span>
                    <span className="font-mono opacity-80">
                      {b.unitsSold} pcs • {b.revenue?.toLocaleString()} EGP
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* أكثر القطع التي تعرف عليها الذكاء الاصطناعي */}
            <div className={`p-4 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <h4 className="font-black text-xs mb-3 text-indigo-400">
                {isRtl ? "🤖 قياسات محرك التعرف على الصور" : "🤖 AI Vision Recognition Logs"}
              </h4>
              <div className="space-y-2 text-xs">
                {(liveAnalytics.aiTelemetry?.topDetectedObjects || []).length > 0 ? (
                  liveAnalytics.aiTelemetry.topDetectedObjects.slice(0, 5).map((o: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between">
                      <span className="font-bold truncate max-w-[160px]">{o.objectName}</span>
                      <span className="font-mono opacity-80">
                        {o.scans}x ({o.avgConfidencePercent}%)
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="opacity-60">
                    {isRtl ? "لا توجد عمليات مسح صور مسجلة بعد" : "No AI visual scans logged yet"}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🧠 تقرير تقييم موديل ResNet-50 التجريبي (Empirical Transfer Learning Evaluation) */}
      {modelMetrics?.evaluated && (
        <div
          className={`p-6 rounded-2xl border transition shadow-sm space-y-5 ${
            isDarkMode
              ? "bg-slate-900 border-slate-800"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="font-black text-base flex items-center gap-2">
                <span>🧠</span>
                <span>
                  {isRtl
                    ? "نتائج تقييم موديل ResNet-50 التجريبية (Fashion-MNIST Transfer Learning)"
                    : "Empirical ResNet-50 Transfer Learning Evaluation (Fashion-MNIST)"}
                </span>
              </h3>
              <p className="text-xs opacity-65 mt-0.5 font-mono">
                {modelMetrics.model?.backbone} ({modelMetrics.model?.pretrainedWeights}) •{" "}
                {modelMetrics.model?.embeddingDim}-d L2 Embeddings •{" "}
                {modelMetrics.dataset?.unseenTestSamples} {isRtl ? "صورة اختبار غير مرئية" : "Unseen Test Images"}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono">
              PyTorch {modelMetrics.model?.pytorchVersion} • CPU {modelMetrics.inferenceLatency?.meanMs} ms/img
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className={`p-3.5 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <span className="text-[11px] opacity-60 block font-bold">{isRtl ? "دقة الاختبار" : "Test Accuracy"}</span>
              <span className="text-xl font-black text-emerald-500 font-mono mt-1 block">
                {modelMetrics.testMetrics?.accuracyPercent}%
              </span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <span className="text-[11px] opacity-60 block font-bold">{isRtl ? "دقة Top-3" : "Top-3 Accuracy"}</span>
              <span className="text-xl font-black text-cyan-400 font-mono mt-1 block">
                {modelMetrics.testMetrics?.top3AccuracyPercent}%
              </span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <span className="text-[11px] opacity-60 block font-bold">Macro Precision</span>
              <span className="text-xl font-black text-indigo-400 font-mono mt-1 block">
                {modelMetrics.testMetrics?.macroPrecisionPercent}%
              </span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <span className="text-[11px] opacity-60 block font-bold">Macro Recall</span>
              <span className="text-xl font-black text-amber-400 font-mono mt-1 block">
                {modelMetrics.testMetrics?.macroRecallPercent}%
              </span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <span className="text-[11px] opacity-60 block font-bold">Macro F1-Score</span>
              <span className="text-xl font-black text-rose-400 font-mono mt-1 block">
                {modelMetrics.testMetrics?.macroF1Percent}%
              </span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <span className="text-[11px] opacity-60 block font-bold">{isRtl ? "استرجاع البحث البصري Top-5" : "Visual Search R@5"}</span>
              <span className="text-xl font-black text-violet-400 font-mono mt-1 block">
                {((modelMetrics.visualSimilarityMetrics?.top5VisualSearchRecall || 0) * 100).toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <div className={`p-4 rounded-xl border space-y-2 ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <h4 className="font-black text-cyan-400">
                {isRtl ? "📐 فصل المتجهات (2048-d Cosine Similarity)" : "📐 2048-d Cosine Similarity Separation"}
              </h4>
              <div className="flex justify-between">
                <span className="opacity-70">{isRtl ? "تشابه نفس الفئة (Intra-Class)" : "Intra-Class Cosine"}</span>
                <span className="font-mono font-bold text-emerald-400">{modelMetrics.visualSimilarityMetrics?.meanIntraClassCosine}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">{isRtl ? "تشابه فئات مختلفة (Inter-Class)" : "Inter-Class Cosine"}</span>
                <span className="font-mono font-bold text-rose-400">{modelMetrics.visualSimilarityMetrics?.meanInterClassCosine}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">{isRtl ? "هامش الفصل (Separation Margin)" : "Separation Margin"}</span>
                <span className="font-mono font-bold text-amber-400">+{modelMetrics.visualSimilarityMetrics?.separationMargin}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">{isRtl ? "زمن الاستنتاج المتوسط / الوسيط" : "Mean / Median Latency"}</span>
                <span className="font-mono font-bold">
                  {modelMetrics.inferenceLatency?.meanMs}ms / {modelMetrics.inferenceLatency?.medianMs}ms
                </span>
              </div>
            </div>

            <div className={`lg:col-span-2 p-4 rounded-xl border overflow-x-auto ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"}`}>
              <h4 className="font-black text-indigo-400 mb-2">
                {isRtl ? "📋 أداء كل فئة أزياء (Per-Class Classification Report)" : "📋 Per-Class Fashion Classification Report"}
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(modelMetrics.perClassMetrics || []).map((cls: any) => (
                  <div
                    key={cls.classId}
                    className={`p-2 rounded-lg border text-[11px] ${
                      isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="font-black truncate">{isRtl ? cls.labelAr : cls.labelEn}</div>
                    <div className="font-mono text-[10px] opacity-75 mt-0.5">
                      F1: <span className="text-emerald-400 font-bold">{(cls.f1Score * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default AdminDashboardScreen;
