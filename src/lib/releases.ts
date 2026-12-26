import type { News } from "./news";

/**
 * Release notes that ship with the app itself.
 *
 * They are merged into `useNews()`, so the changelog is visible to everyone even before a
 * SUPER ADMIN publishes anything in Firebase (and without needing a database row).
 * A post published from the admin panel with the same id/title wins over the copy here.
 */
export const APP_VERSION = "BETA 3.6";

export const RELEASES: News[] = [
  {
    id: "release-beta-3.6",
    title: "تحديث BETA 3.6 ❄️",
    category: "news",
    authorName: "العظمة",
    pinned: false,
    createdAt: Date.UTC(2026, 11, 25, 18, 30),
    body: `❄️ تحديث BETA 3.6 — The Frozen Legacy

ما الجديد في هذا التحديث:

• الشات: لما تخرج من المحادثة وترجع لها، صارت تفتح على آخر رسالة بدل ما ترجعك لأول الشات من فوق.
• الشات: الصور المشتركة كانت تزحّط المكان بعد التحميل — الآن الشات يبقى ثابت على آخر رسالة.
• إنستغرام: تحديث روابط الأعضاء — تونة @y7ydr وحسن @xflay_1.
• الصور: صور الأعضاء الثمانية صارت بخلفية شفافة (PNG حقيقي) بدل الخلفية السوداء، وتظهر مقطوعة على البطاقة.
• الشعار: نجمة العظمة + كلمة «العظمة» + صورة الأسماء + الخلفية — كلها موجودة الآن وتظهر بشكل صحيح بدون روابط مكسورة.
• الأيقونات: أيقونة التطبيق (PWA) وأيقونة الهاتف صارت مبنية من شعار العظمة نفسه.
• الاستقرار: إصلاح فشل النشر على Vercel، و/api/health يوضّح سبب أي مشكلة في قاعدة البيانات.
• رفع الصور في الأخبار والشات يحافظ على الشفافية بدل ما يضيف خلفية.

GREATNESS — A LEGEND IS NEVER FROZEN.`,
  },
];
