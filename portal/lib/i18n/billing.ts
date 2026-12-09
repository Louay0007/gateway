/**
 * Billing i18n — FR (default), AR (RTL), EN.
 *
 * Scope is deliberate: these strings cover the money surface — the plan
 * cards, the paywall vocabulary, and the checkout page. The rest of the
 * portal is English, and a site-wide i18n migration is a separate piece of
 * work — this module is the seam that makes it a translation job rather
 * than a re-architecture.
 *
 * It was `i18n/d17.ts` named after the manual-transfer rail, which made a
 * file the paywall depends on look like a file only payments use. The keys
 * moved with it (`billing.` rather than `d17.`) so nothing reads as
 * belonging to a rail that is no longer on the customer surface.
 *
 * Resolution order: `?lang=` query → `lang` cookie → `fr`. Arabic sets
 * `dir="rtl"` (see billingDir()).
 */

export type BillingLang = 'fr' | 'ar' | 'en';

export const BILLING_LANGS: readonly BillingLang[] = ['fr', 'ar', 'en'];

/** Is this a right-to-left script? */
export function billingDir(lang: BillingLang): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

export function isBillingLang(value: string | null | undefined): value is BillingLang {
  return value === 'fr' || value === 'ar' || value === 'en';
}

type Dict = Record<string, string>;

const fr: Dict = {
  'billing.method': 'D17 (La Poste Tunisienne)',
  'billing.method_hint': "Virement mobile via l'application D17 (DigiPostBank)",

  'billing.instructions_title': 'Payer avec D17',
  'billing.instructions_subtitle': "Suivez les étapes dans l'application D17, puis envoyez le numéro d'autorisation.",
  'billing.step1': "Ouvrez l'application D17 (DigiPostBank).",
  'billing.step2': "Accueil > « Transfert d'argent ».",
  'billing.step3': 'Saisissez le montant EXACT :',
  'billing.step4': 'Saisissez le numéro du destinataire :',
  'billing.step5': "Confirmez avec votre code PIN, puis notez le numéro d'autorisation affiché par D17.",
  'billing.copy': 'Copier',
  'billing.copied': 'Copié',
  'billing.summary_plan': 'Plan',
  'billing.summary_reference': 'Référence',
  'billing.summary_amount': 'Montant à transférer',
  'billing.summary_promo': 'Remise : −{percent}% (première période)',
  'billing.summary_deadline': 'À payer avant',
  'billing.summary_status': 'Statut',
  'billing.notice': "Votre abonnement n'est confirmé qu'après vérification du paiement (en général sous {hours} heures).",
  'billing.no_pin_notice': 'Ne communiquez jamais votre code PIN, votre numéro de carte ou votre CIN. Nous ne vous les demanderons jamais.',
  'billing.continue': "J'ai effectué le virement",
  'billing.back_dashboard': 'Retour au tableau de bord',

  'billing.proof_title': 'Confirmer votre paiement',
  'billing.proof_subtitle': "Collez le numéro d'autorisation affiché par D17 après le transfert.",
  'billing.field_auth': "Numéro d'autorisation D17",
  'billing.field_auth_hint': "4 à 32 caractères, tel qu'affiché par l'application.",
  'billing.field_phone': 'Numéro de téléphone utilisé',
  'billing.field_phone_hint': '8 chiffres, sans indicatif.',
  'billing.field_screenshot': "Capture d'écran (facultatif)",
  'billing.field_screenshot_hint': 'JPG, PNG ou WebP. 3 Mo maximum. Elle aide la vérification.',
  'billing.field_confirm': 'Je confirme avoir transféré le montant exact.',
  'billing.submit': 'Envoyer la preuve de paiement',
  'billing.submitting': 'Envoi…',
  'billing.err_auth_format': "Le numéro d'autorisation doit contenir 4 à 32 caractères alphanumériques.",
  'billing.err_auth_duplicate': "Ce numéro d'autorisation a déjà été utilisé. S'il s'agit d'une erreur, contactez-nous.",
  'billing.err_phone': 'Le numéro de téléphone doit contenir 8 chiffres.',
  'billing.err_confirm': 'Merci de confirmer le montant exact transféré.',
  'billing.err_screenshot': "Capture d'écran invalide (JPG/PNG/WebP, 3 Mo maximum).",
  'billing.err_ratelimited': 'Trop de tentatives. Réessayez plus tard.',
  'billing.err_expired': 'Le délai de paiement est dépassé. Recommencez le paiement.',
  'billing.err_generic': "L'envoi a échoué. Réessayez plus tard.",

  'billing.waiting_title': 'Preuve de paiement reçue',
  'billing.waiting_subtitle': "Nous vérifions votre virement D17. Votre abonnement s'activera automatiquement après validation.",
  'billing.waiting_email_note': 'Un e-mail de confirmation vous a été envoyé.',
  'billing.waiting_review': 'Votre paiement est en cours de contrôle renforcé (délai habituellement un peu plus long).',
  'billing.resubmit': 'Envoyer une nouvelle preuve',

  'billing.rejected_banner': 'Votre preuve de paiement a été refusée : {reason}. Vous pouvez en envoyer une nouvelle.',
  'billing.status_pending': 'En attente de paiement',
  'billing.status_submitted': 'Preuve envoyée',
  'billing.status_paid': 'Payé',
  'billing.status_rejected': 'Refusé',
  'billing.status_expired': 'Expiré',

  'billing.email_received_subject': 'Nous avons reçu votre preuve de paiement D17',
  'billing.email_received_body':
    "Bonjour,\n\nNous avons bien reçu votre preuve de paiement D17 pour l'abonnement {plan} " +
    "({amount} DT).\n\nNous vérifions le virement dans l'application D17 — cela prend en général " +
    "moins de {hours} heures. Votre abonnement sera activé automatiquement après validation, " +
    "et vous recevrez un e-mail de confirmation.\n\nNuméro d'autorisation : {auth}\n\n" +
    "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.",
  'billing.email_approved_subject': 'Paiement confirmé — votre abonnement est actif',
  'billing.email_approved_body':
    'Bonjour,\n\nFélicitations ! Votre paiement D17 de {amount} DT a été vérifié et votre abonnement {plan} est maintenant actif.\n\n' +
    'Votre plan Pro inclut :\n' +
    '• 50M jetons partagés entre Smart, Frontier et Fable, par mois\n' +
    '• 300 requêtes par minute\n' +
    '• 1,5M tokens par minute\n' +
    '• Jusqu\'à 15 clés API\n' +
    '• Support prioritaire\n\n' +
    'Vous pouvez maintenant créer vos clés API et commencer à utiliser l\'API.\n\nMerci pour votre confiance !',
  'billing.email_rejected_subject': 'Votre preuve de paiement D17 a été refusée',
  'billing.email_rejected_body':
    "Bonjour,\n\nNous n'avons pas pu vérifier votre paiement D17 de {amount} DT.\n\n" +
    "Motif : {reason}\n\nVous pouvez envoyer une nouvelle preuve depuis votre espace " +
    "abonnement. Si vous pensez qu'il s'agit d'une erreur, répondez à cet e-mail.",

  'billing.notify_admin_subject': '[D17] Nouvelle preuve de paiement à vérifier',
  'billing.notify_admin_body':
    "Une preuve de paiement D17 attend vérification.\n\n" +
    "Organisation : {org}\nAbonnement : {plan}\nMontant : {amount} DT\n" +
    "Numéro d'autorisation : {auth}\nTéléphone expéditeur : {phone}\n" +
    "Soumise : {submittedAt}\n\n" +
    "Vérifiez dans D17 > historique des transactions : le montant, le numéro " +
    "expéditeur, le numéro d'autorisation et une date récente.",

  // ── Stepper labels ──────────────────────────────────────────────────
  'billing.step_transfer': 'Transfert',
  'billing.step_proof': 'Preuve',
  'billing.step_verify': 'Vérification',
  'billing.step_active': 'Actif',

  // ── State explanations ──────────────────────────────────────────────
  'billing.state_pending_explain': "Effectuez le virement dans l'application D17, puis soumettez votre preuve ci-dessous.",
  'billing.state_submitted_explain': "Notre équipe vérifie votre transfert. Vous recevrez un e-mail dès que votre abonnement sera activé.",
  'billing.state_rejected_explain': "La preuve fournie n'a pas pu être vérifiée. Vérifiez les informations et soumettez une nouvelle preuve.",
  'billing.state_expired_explain': 'Le délai de paiement est dépassé. Veuillez recommencer le processus de paiement.',
  'billing.state_paid_explain': "Votre paiement a été confirmé. Votre abonnement est actif et prêt à l'emploi.",

  // ── Plan features ───────────────────────────────────────────────────
  'billing.plan_starter_name': 'Starter',
  'billing.plan_pro_name': 'Pro',
  'billing.plan_recommended': 'Recommandé',
  'billing.plan_current': 'Plan actuel',
  'billing.plan_choose': 'Choisir ce plan',
  'billing.plan_talk': 'Parlons de ce plan',
  'billing.plan_upgrade': 'Passer à ce plan',
  'billing.feat_frontier_model': 'Modèle frontier (entreprise)',
  'billing.feat_keys': '{count} clés API',
  'billing.feat_rpm': '{count} appels/min',
  'billing.feat_tpm': '{count} tokens/min',
  'billing.feat_support': 'Support prioritaire',
  'billing.feat_budget': 'Budget mensuel inclus : {amount}',
  'billing.feat_pool_tokens': '{count} tokens partagés / période',
  'billing.feat_fast_tokens': '{count} tokens rapides / période',
  'billing.feat_smart_tokens': '{count} tokens intelligents / période',
  'billing.feat_frontier_tokens': '{count} tokens frontier / période',
  'billing.feat_fable_tokens': '{count} tokens fable / période',
  'billing.token_limit_exceeded': 'Budget de tokens épuisé pour {model}',
};

const ar: Dict = {
  'billing.method': 'D17 (البريد التونسي)',
  'billing.method_hint': 'تحويل عبر تطبيق D17 (DigiPostBank)',

  'billing.instructions_title': 'الدفع عبر D17',
  'billing.instructions_subtitle': 'اتبع الخطوات في تطبيق D17 ثم أرسل رقم التفويض.',
  'billing.step1': 'افتح تطبيق D17 (DigiPostBank).',
  'billing.step2': 'الرئيسية > «تحويل أموال».',
  'billing.step3': 'أدخل المبلغ بالضبط:',
  'billing.step4': 'أدخل رقم المستلم:',
  'billing.step5': 'أكد برقمك السري، ثم دون رقم التفويض الذي يظهر في التطبيق.',
  'billing.copy': 'نسخ',
  'billing.copied': 'تم النسخ',
  'billing.summary_plan': 'الخطة',
  'billing.summary_reference': 'المرجع',
  'billing.summary_amount': 'المبلغ المطلوب تحويله',
  'billing.summary_promo': 'خصم: −{percent}% (الفترة الأولى)',
  'billing.summary_deadline': 'الدفع قبل',
  'billing.summary_status': 'الحالة',
  'billing.notice': 'لا يتم تأكيد اشتراكك إلا بعد التحقق من الدفع (عادة خلال {hours} ساعة).',
  'billing.no_pin_notice': 'لا تشارك رقمك السري أو رقم بطاقتك أو ب.ت.و. أبداً — لن نطلبها منك.',
  'billing.continue': 'قمت بالتحويل',
  'billing.back_dashboard': 'العودة إلى لوحة التحكم',

  'billing.proof_title': 'تأكيد الدفع',
  'billing.proof_subtitle': 'الصق رقم التفويض الذي ظهر في تطبيق D17 بعد التحويل.',
  'billing.field_auth': 'رقم التفويض D17',
  'billing.field_auth_hint': 'من 4 إلى 32 حرفاً كما يظهر في التطبيق.',
  'billing.field_phone': 'رقم الهاتف المستخدم',
  'billing.field_phone_hint': '8 أرقام بدون الإندicator.',
  'billing.field_screenshot': 'لقطة شاشة (اختياري)',
  'billing.field_screenshot_hint': 'JPG أو PNG أو WebP. 3 ميغابايت كحد أقصى.',
  'billing.field_confirm': 'أؤكد أنني حوّلت المبلغ بالضبط.',
  'billing.submit': 'إرسال إثبات الدفع',
  'billing.submitting': 'جارٍ الإرسال…',
  'billing.err_auth_format': 'يجب أن يحتوي رقم التفويض على 4 إلى 32 حرفاً أو رقماً.',
  'billing.err_auth_duplicate': 'رقم التفويض هذا مستخدم مسبقاً. إذا كان الأمر خطأً، تواصل معنا.',
  'billing.err_phone': 'يجب أن يحتوي رقم الهاتف على 8 أرقام.',
  'billing.err_confirm': 'يرجى تأكيد أنك حوّلت المبلغ بالضبط.',
  'billing.err_screenshot': 'لقطة الشاشة غير صالحة (JPG/PNG/WebP، 3 ميغابايت كحد أقصى).',
  'billing.err_ratelimited': 'محاولات كثيرة. أعد المحاولة لاحقاً.',
  'billing.err_expired': 'انتهت مهلة الدفع. يرجى إعادة المحاولة.',
  'billing.err_generic': 'فشل الإرسال. أعد المحاولة لاحقاً.',

  'billing.waiting_title': 'تم استلام إثبات الدفع',
  'billing.waiting_subtitle': 'نقوم بالتحقق من تحويل D17. سيتم تفعيل اشتراكك تلقائياً بعد الموافقة.',
  'billing.waiting_email_note': 'تم إرسال بريد تأكيد.',
  'billing.waiting_review': 'دفعك قيد المراجعة المعززة (المدة عادة أطول قليلاً).',
  'billing.resubmit': 'إرسال إثبات جديد',

  'billing.rejected_banner': 'تم رفض إثبات الدفع: {reason}. يمكنك إرسال إثبات جديد.',
  'billing.status_pending': 'في انتظار الدفع',
  'billing.status_submitted': 'تم إرسال الإثبات',
  'billing.status_paid': 'مدفوع',
  'billing.status_rejected': 'مرفوض',
  'billing.status_expired': 'منتهي',

  'billing.email_received_subject': 'وصلنا إثبات دفعك عبر D17',
  'billing.email_received_body':
    'مرحباً،\n\nوصلنا إثبات دفعك عبر D17 لاشتراك {plan} ({amount} د.ت).\n\n' +
    'نقوم بالتحقق من التحويل في تطبيق D17 — عادة خلال أقل من {hours} ساعة. ' +
    'سيتم تفعيل اشتراكك تلقائياً بعد التحقق، وستصلك رسالة تأكيد.\n\n' +
    'رقم التفويض: {auth}\n\nإذا لم تطلب ذلك، تجاهل هذه الرسالة.',
  'billing.email_approved_subject': 'تم تأكيد الدفع — اشتراكك نشط',
  'billing.email_approved_body':
    'مرحباً،\n\nتهانينا! تم التحقق من دفعتك عبر D17 بمبلغ {amount} د.ت واشتراك {plan} نشط الآن.\n\n' +
    'يتضمن خطة Pro:\n' +
    '• 50 مليون رمز مشترك بين Smart وFrontier وFable شهرياً\n' +
    '• 300 طلب في الدقيقة\n' +
    '• 1.5 مليون رمز في الدقيقة\n' +
    '• حتى 15 مفتاح API\n' +
    '• دعم ذو أولوية\n\n' +
    'يمكنك الآن إنشاء مفاتيح API والبدء في استخدام الخدمة.\n\nشكراً لثقتك بنا!',
  'billing.email_rejected_subject': 'تم رفض إثبات دفعك عبر D17',
  'billing.email_rejected_body':
    'مرحباً،\n\nلم نتمكن من التحقق من دفعتك عبر D17 بمبلغ {amount} د.ت.\n\n' +
    'السبب: {reason}\n\nيمكنك إرسال إثبات جديد من صفحة اشتراكك. إذا كنت تعتقد أنه خطأ، ' +
    'يرجى الرد على هذه الرسالة.',

  'billing.notify_admin_subject': '[D17] إثبات دفع جديد بحاجة إلى تحقق',
  'billing.notify_admin_body':
    'إثبات دفع D17 في انتظار التحقق.\n\n' +
    'المنظمة: {org}\nالاشتراك: {plan}\nالمبلغ: {amount} د.ت\n' +
    'رقم التفويض: {auth}\nهاتف المُرسل: {phone}\n' +
    'تاريخ الإرسال: {submittedAt}\n\n' +
    'تحقق في D17 > سجل المعاملات: المبلغ، رقم المُرسل، رقم التفويض، وتاريخ قريب.',

  // ── Stepper labels ──────────────────────────────────────────────────
  'billing.step_transfer': 'التحويل',
  'billing.step_proof': 'الإثبات',
  'billing.step_verify': 'التحقق',
  'billing.step_active': 'نشط',

  // ── State explanations ──────────────────────────────────────────────
  'billing.state_pending_explain': 'قم بالتحويل في تطبيق D17، ثم أرسل إثباتك أدناه.',
  'billing.state_submitted_explain': 'يقوم فريقنا بالتحقق من تحويلك. ستتلقى بريداً إلكترونياً عند تفعيل اشتراكك.',
  'billing.state_rejected_explain': 'تعذر التحقق من الإثبات المقدم. تحقق من التفاصيل وأرسل إثباتاً جديداً.',
  'billing.state_expired_explain': 'انتهت مهلة الدفع. يرجى إعادة بدء عملية الدفع.',
  'billing.state_paid_explain': 'تم تأكيد دفعتك. اشتراكك نشط وجاهز للاستخدام.',

  // ── Plan features ───────────────────────────────────────────────────
  'billing.plan_starter_name': 'Starter',
  'billing.plan_pro_name': 'Pro',
  'billing.plan_recommended': 'موصى به',
  'billing.plan_current': 'الخطة الحالية',
  'billing.plan_choose': 'اختر هذه الخطة',
  'billing.plan_talk': 'لنتحدث عن هذه الخطة',
  'billing.plan_upgrade': 'الترقية إلى هذه الخطة',
  'billing.feat_frontier_model': 'نموذج frontier (مؤسسات)',
  'billing.feat_keys': '{count} مفاتيح API',
  'billing.feat_rpm': '{count} طلب/دقيقة',
  'billing.feat_tpm': '{count} رمز/دقيقة',
  'billing.feat_support': 'دعم ذو أولوية',
  'billing.feat_budget': 'ميزانية شهرية مضمنة: {amount}',
  'billing.feat_pool_tokens': '{count} رمز مشترك / الفترة',
  'billing.feat_fast_tokens': '{count} رمز سريع / الفترة',
  'billing.feat_smart_tokens': '{count} رمز ذكي / الفترة',
  'billing.feat_frontier_tokens': '{count} رمز متقدم / الفترة',
  'billing.feat_fable_tokens': '{count} رمز fable / الفترة',
  'billing.token_limit_exceeded': 'تم استهلاك ميزانية الرموز لـ {model}',
};

const en: Dict = {
  'billing.method': 'D17 (La Poste Tunisienne)',
  'billing.method_hint': 'Mobile transfer via the D17 app (DigiPostBank)',

  'billing.instructions_title': 'Pay with D17',
  'billing.instructions_subtitle': 'Follow the steps in the D17 app, then send us the authorization number.',
  'billing.step1': 'Open the D17 app (DigiPostBank).',
  'billing.step2': "Home > \"Transfert d'argent\".",
  'billing.step3': 'Enter the EXACT amount:',
  'billing.step4': 'Enter the recipient number:',
  'billing.step5': 'Confirm with your PIN, then write down the authorization number D17 shows.',
  'billing.copy': 'Copy',
  'billing.copied': 'Copied',
  'billing.summary_plan': 'Plan',
  'billing.summary_reference': 'Reference',
  'billing.summary_amount': 'Amount to transfer',
  'billing.summary_promo': 'Discount: −{percent}% (first period)',
  'billing.summary_deadline': 'Pay before',
  'billing.summary_status': 'Status',
  'billing.notice': 'Your subscription is confirmed only after we verify the payment (usually within {hours} hours).',
  'billing.no_pin_notice': 'Never share your PIN, card number, or CIN. We will never ask for them.',
  'billing.continue': 'I have made the transfer',
  'billing.back_dashboard': 'Back to dashboard',

  'billing.proof_title': 'Confirm your payment',
  'billing.proof_subtitle': 'Paste the authorization number D17 showed after the transfer.',
  'billing.field_auth': 'D17 authorization number',
  'billing.field_auth_hint': '4 to 32 characters, as shown in the app.',
  'billing.field_phone': 'Phone number you paid from',
  'billing.field_phone_hint': '8 digits, no country code.',
  'billing.field_screenshot': 'Screenshot (optional)',
  'billing.field_screenshot_hint': 'JPG, PNG, or WebP. 3 MB maximum.',
  'billing.field_confirm': 'I confirm I transferred the exact amount.',
  'billing.submit': 'Submit payment proof',
  'billing.submitting': 'Submitting…',
  'billing.err_auth_format': 'The authorization number must be 4 to 32 alphanumeric characters.',
  'billing.err_auth_duplicate': 'This authorization number has already been used. If that is wrong, contact us.',
  'billing.err_phone': 'The phone number must be 8 digits.',
  'billing.err_confirm': 'Please confirm you transferred the exact amount.',
  'billing.err_screenshot': 'Invalid screenshot (JPG/PNG/WebP, 3 MB max).',
  'billing.err_ratelimited': 'Too many attempts. Try again later.',
  'billing.err_expired': 'The payment window has passed. Start again.',
  'billing.err_generic': 'Submission failed. Try again later.',

  'billing.waiting_title': 'Payment proof received',
  'billing.waiting_subtitle': 'We are verifying your D17 transfer. Your subscription activates automatically once approved.',
  'billing.waiting_email_note': 'A confirmation email has been sent.',
  'billing.waiting_review': 'Your payment is under enhanced review (usually a little slower).',
  'billing.resubmit': 'Submit a new proof',

  'billing.rejected_banner': 'Your payment proof was rejected: {reason}. You can submit a new one.',
  'billing.status_pending': 'Awaiting payment',
  'billing.status_submitted': 'Proof submitted',
  'billing.status_paid': 'Paid',
  'billing.status_rejected': 'Rejected',
  'billing.status_expired': 'Expired',

  'billing.email_received_subject': 'We received your D17 payment proof',
  'billing.email_received_body':
    'Hello,\n\nWe received your D17 payment proof for the {plan} subscription ({amount} DT).\n\n' +
    'We verify the transfer in the D17 app — usually within {hours} hours. Your subscription ' +
    'activates automatically once verified, and you will get a confirmation email.\n\n' +
    'Authorization number: {auth}\n\nIf you did not make this request, ignore this email.',
  'billing.email_approved_subject': 'Payment confirmed — your subscription is active',
  'billing.email_approved_body':
    'Hello,\n\nCongratulations! Your D17 payment of {amount} DT has been verified and your {plan} subscription is now active.\n\n' +
    'Your Pro plan includes:\n' +
    '• 50M tokens shared across Smart, Frontier and Fable, per month\n' +
    '• 300 requests per minute\n' +
    '• 1.5M tokens per minute\n' +
    '• Up to 15 API keys\n' +
    '• Priority support\n\n' +
    'You can now create your API keys and start using the API.\n\nThank you for your trust!',
  'billing.email_rejected_subject': 'Your D17 payment proof was rejected',
  'billing.email_rejected_body':
    'Hello,\n\nWe could not verify your D17 payment of {amount} DT.\n\n' +
    'Reason: {reason}\n\nYou can submit a new proof from your subscription page. If you believe ' +
    'this is a mistake, reply to this email.',

  'billing.notify_admin_subject': '[D17] New payment proof to verify',
  'billing.notify_admin_body':
    'A D17 payment proof is waiting for verification.\n\n' +
    'Organization: {org}\nSubscription: {plan}\nAmount: {amount} DT\n' +
    'Authorization number: {auth}\nSender phone: {phone}\n' +
    'Submitted: {submittedAt}\n\n' +
    'Verify in D17 > transaction history: the amount, the sender phone, the ' +
    'authorization number, and a recent date.',

  // ── Stepper labels ──────────────────────────────────────────────────
  'billing.step_transfer': 'Transfer',
  'billing.step_proof': 'Proof',
  'billing.step_verify': 'Verification',
  'billing.step_active': 'Active',

  // ── State explanations ──────────────────────────────────────────────
  'billing.state_pending_explain': 'Make the transfer in the D17 app, then submit your proof below.',
  'billing.state_submitted_explain': 'Our team is verifying your transfer. You will receive an email once your subscription is activated.',
  'billing.state_rejected_explain': 'The proof provided could not be verified. Check the details and submit a new proof.',
  'billing.state_expired_explain': 'The payment deadline has passed. Please restart the payment process.',
  'billing.state_paid_explain': 'Your payment has been confirmed. Your subscription is active and ready to use.',

  // ── Plan features ───────────────────────────────────────────────────
  'billing.plan_starter_name': 'Starter',
  'billing.plan_pro_name': 'Pro',
  'billing.plan_recommended': 'Recommended',
  'billing.plan_current': 'Current plan',
  'billing.plan_choose': 'Choose this plan',
  'billing.plan_talk': 'Talk to us',
  'billing.plan_upgrade': 'Upgrade to this plan',
  'billing.feat_frontier_model': 'Frontier model (enterprise)',
  'billing.feat_keys': '{count} API keys',
  'billing.feat_rpm': '{count} calls/min (rate limit)',
  'billing.feat_tpm': '{count} tokens/min',
  'billing.feat_support': 'Priority support',
  'billing.feat_budget': 'Monthly budget included: {amount}',
  'billing.feat_pool_tokens': '{count} shared tokens / period',
  'billing.feat_fast_tokens': '{count} fast tokens / period',
  'billing.feat_smart_tokens': '{count} smart tokens / period',
  'billing.feat_frontier_tokens': '{count} frontier tokens / period',
  'billing.feat_fable_tokens': '{count} fable tokens / period',
  'billing.token_limit_exceeded': 'Token budget exhausted for {model}',
};

const DICTS: Record<BillingLang, Dict> = { fr, ar, en };

/** Translate a key, filling {placeholders}. Falls back to FR, then the key. */
export function tBilling(lang: BillingLang, key: string, vars?: Record<string, string>): string {
  const raw = DICTS[lang]?.[key] ?? DICTS.fr[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m);
}
