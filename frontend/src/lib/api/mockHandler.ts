import {
  dashboardData,
  executiveData,
  analyticsData,
  usersData,
  propertiesData,
  kycData,
  financialsData,
  moderationData,
  supportData,
  reportsData,
  rolesData,
  systemData,
  settingsData,
  authData,
} from '@/data/mock';
import type { RequestOptions } from './client';

import type { PropertyDetail, KycDetail } from './types';

// Simulated delay to mimic real network behavior and preserve loading states
const MOCK_LATENCY_MS = 60;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// In-memory clone of settings to allow real-time toggling during development
let currentSettings = { ...settingsData };

// ── Demo-only state for screens whose real flows need the live server ──
type DemoRecord = Record<string, unknown> & { revision: number };
const demoSupport = new Map<string, DemoRecord>();
const demoTours = new Map<string, DemoRecord>();
const ago = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
const DEMO_TEAM = [{ id: 'staff-dina', name: 'دينا حسام' }, { id: 'staff-salma', name: 'سلمى رشدي' }, { id: 'staff-ahmed', name: 'أحمد العدل' }];
const demoOnly = (what: string) => new Error(`${what} لا يُنفَّذ في الوضع التجريبي. اتصل بالخادم الفعلي لإتمامه.`);

function demoTicket(id: string): DemoRecord {
  const existing = demoSupport.get(id);
  if (existing) return existing;
  const base = supportData.tickets.find((t) => t.rawId === id || t.id === id) ?? supportData.tickets[0];
  const ticket: DemoRecord = {
    ...base, id, reference: base.id, revision: 3, escalated: false, assigned_to_id: 'staff-dina',
    workspace: base.userType === 'مالك' ? 'حساب مالك' : 'حساب مستأجر',
    messages: [
      { id: 'm1', sender: 'user', body: base.notes || base.subject, created_at: ago(180), attachments: [{ id: 'f1', name: 'إيصال-التحويل.jpg', url: '' }] },
      { id: 'm2', sender: 'support', body: 'شكرًا لتواصلك. نراجع الطلب مع الطرف الآخر وسنعود إليك خلال ساعتين.', created_at: ago(150), attachments: [] },
      { id: 'm3', sender: 'user', body: 'تمام، في انتظار الرد.', created_at: ago(120), attachments: [] },
    ],
    internal_notes: [{ id: 'n1', actor: 'دينا حسام', body: 'تم التواصل مع المالك هاتفيًا، ووعد بالرد اليوم.', created_at: ago(95) }],
    transitions: [
      { id: 't1', revision: 1, action: 'claim', reason: 'استلام التذكرة', actor: 'دينا حسام', assignee: null, created_at: ago(170) },
      { id: 't2', revision: 2, action: 'reply', reason: 'رد أولي للمستخدم', actor: 'دينا حسام', assignee: null, created_at: ago(150) },
      { id: 't3', revision: 3, action: 'note', reason: 'متابعة مع المالك', actor: 'دينا حسام', assignee: null, created_at: ago(95) },
    ],
    actions: { reply: true, resolve: true, claim: false, assign: true, escalate: true, note: true, request_information: true, accept_information: true, return_information: true, withdraw_information: true, request_evidence: true, mark_evidence_conflicting: true },
    rental_context: { 'العقار': 'شقة مدينة نصر – الدور الثالث', 'رقم الحجز': 'BK-441' },
    information_requests: [{
      id: 'ir1', revision: 1, prompt: 'من فضلك أرسل صورة إيصال التحويل البنكي.', status: 'answer_sent', source_message_id: 'm2', answer_message_id: 'm1', can_answer: false,
      history: [{ id: 'h1', action: 'request_information', revision: 1, reason: 'طلب معلومات إضافية من صاحب التذكرة.', answer_message_id: null, created_at: ago(160) }],
    }],
  };
  demoSupport.set(id, ticket);
  return ticket;
}

function applySupportCommand(ticket: DemoRecord, body: Record<string, unknown>) {
  const action = String(body.action);
  const reason = String(body.reason ?? '');
  const now = new Date().toISOString();
  ticket.revision += 1;
  const list = (key: string) => ticket[key] as Record<string, unknown>[];
  let assignee: string | null = null;
  if (action === 'reply' || action === 'resolve') list('messages').push({ id: `m${ticket.revision}`, sender: 'support', body: String(body.body ?? ''), created_at: now, attachments: [] });
  if (action === 'resolve') { ticket.status = 'محلول'; ticket.actions = { ...(ticket.actions as object), reply: false, resolve: false }; }
  if (action === 'note') list('internal_notes').push({ id: `n${ticket.revision}`, actor: 'Demo administrator', body: reason, created_at: now });
  if (action === 'claim') ticket.assignedTo = 'Demo administrator';
  if (action === 'escalate') ticket.escalated = true;
  if (action === 'assign') { assignee = DEMO_TEAM.find((m) => m.id === body.assignee_id)?.name ?? null; ticket.assignedTo = assignee; }
  const requests = list('information_requests');
  if (action === 'request_information' || action === 'request_evidence') requests.push({ id: `ir${ticket.revision}`, revision: 1, prompt: String(body.prompt ?? ''), status: 'requested', source_message_id: '', answer_message_id: null, can_answer: true, history: [{ id: `h${ticket.revision}`, action, revision: 1, reason, answer_message_id: null, created_at: now }] });
  const target = requests.find((r) => r.id === body.information_request_id);
  if (target) {
    target.status = action === 'accept_information' ? 'accepted' : action === 'withdraw_information' ? 'withdrawn' : action === 'return_information' ? 'requested' : target.status;
    target.revision = Number(target.revision) + 1;
    (target.history as unknown[]).push({ id: `h${ticket.revision}`, action, revision: target.revision, reason, answer_message_id: null, created_at: now });
  }
  list('transitions').push({ id: `t${ticket.revision}`, revision: ticket.revision, action, reason, actor: 'Demo administrator', assignee, created_at: now });
}

function demoTour(id: string, title: string, kind: string, state: string, minutes: number): DemoRecord {
  return {
    id, revision: 1, tour_id: `tour-${id}`, asset_id: 'prop-1', asset_kind: 'property', title, kind, draft_version: 2, source_hash: `hash-${id}`,
    processing_state: 'ready', review_state: state, stage: 'المخرجات جاهزة للفحص',
    report: { rooms: 5, panoramas: 12, blurred_faces: 2, blurred_plates: 0, warnings: ['صورة الحمام منخفضة الإضاءة'] },
    can_review: state === 'pending', review_blocker: state === 'pending' ? '' : 'صدر قرار لهذا الإصدار بالفعل.',
    variants: [{ id: `${id}-overview`, context: 'overview', scope_fingerprint: 'demo' }],
    history: state === 'pending' ? [] : [{ decision: state, reason: state === 'approved' ? 'المخرجات مطابقة للوصف.' : 'صور غرفة النوم ناقصة.', public_reason: state === 'rejected' ? 'أعد تصوير غرفة النوم الرئيسية.' : '', source_hash: `hash-${id}`, created_at: ago(minutes) }],
  };
}
function demoTourList() {
  if (!demoTours.size) {
    [demoTour('rev-1', 'شقة مدينة نصر – 3 غرف', 'panorama_360', 'pending', 0), demoTour('rev-2', 'فيلا التجمع الخامس', 'model_3d', 'pending', 0),
      demoTour('rev-3', 'ستوديو المعادي', 'panorama_360', 'approved', 600), demoTour('rev-4', 'دوبلكس الشيخ زايد', 'model_3d', 'rejected', 1500)]
      .forEach((tour) => demoTours.set(String(tour.id), tour));
  }
  return [...demoTours.values()];
}

const DEMO_CLOSURES = [{
  id: 'closure-1', user_id: 'u-7', account_name: 'محمود حسن', revision: 2, status: 'awaiting_settlement', active: true,
  reason: 'لم أعد أستخدم التطبيق وأرغب في حذف بياناتي.', decision_reason: '', erasure_pending: false,
  blockers: [{ code: 'open_booking', label: 'حجز نشط لم يكتمل', count: 1 }, { code: 'payout_pending', label: 'مستحقات لم تُحوَّل', count: 1 }],
  history: [{ action: 'requested', revision: 1, reason: 'طلب المستخدم الحذف من التطبيق.', at: ago(2880) }, { action: 'awaiting_settlement', revision: 2, reason: 'وُجدت موانع مالية.', at: ago(2700) }],
}, {
  id: 'closure-2', user_id: 'u-9', account_name: 'نورا كمال', revision: 3, status: 'completed', active: false,
  reason: 'إنشاء حساب جديد ببريد مختلف.', decision_reason: 'اكتمل الحذف.', erasure_pending: true, blockers: [],
  history: [{ action: 'requested', revision: 1, reason: 'طلب المستخدم الحذف.', at: ago(10080) }, { action: 'completed', revision: 3, reason: 'لا موانع.', at: ago(8640) }],
}];

export async function handleMockRequest<T = unknown>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  await sleep(MOCK_LATENCY_MS);

  // Normalize endpoint: strip trailing slash and extract query if present
  const [path, queryString] = endpoint.split('?');
  const cleanPath = path.replace(/\/+$/, '');

  // Parse params combining options.params and URL query parameters
  const params: Record<string, string | number | boolean | undefined | null> = {
    ...(options.params || {}),
  };
  if (queryString) {
    const searchParams = new URLSearchParams(queryString);
    searchParams.forEach((val, key) => {
      if (params[key] === undefined) {
        params[key] = val;
      }
    });
  }

  const method = (options.method || 'GET').toUpperCase();

  // 1. Authentication
  if (cleanPath === '/api/v1/auth/login') {
    return {
      message: 'تم تسجيل الدخول بنجاح (وضع البيانات التجريبية)',
      data: {
        access: authData.access,
        refresh: authData.refresh,
        user: authData.user,
      },
      access: authData.access,
      refresh: authData.refresh,
      user: authData.user,
    } as unknown as T;
  }

  if (cleanPath === '/api/v1/auth/logout') {
    return { message: 'تم تسجيل الخروج بنجاح' } as unknown as T;
  }

  // 2. Dashboards
  // Demonstration readings are stamped with the request time; they are never live figures.
  const demoPeriod = () => {
    const through = new Date();
    return { from: new Date(through.getTime() - 30 * 86400000).toISOString(), through: through.toISOString(), measured_at: through.toISOString() };
  };

  if (cleanPath === '/api/v1/admin/dashboard/executive') {
    return { period: demoPeriod(), ...executiveData } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/dashboard') {
    return { period: demoPeriod(), ...dashboardData } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/followups') {
    return {
      measured_at: new Date().toISOString(),
      results: [
        { id: 'kyc', title: 'طلبات توثيق بانتظار المراجعة', count: 4, href: '/admin/kyc' },
        { id: 'properties', title: 'عقارات بانتظار المراجعة', count: 3, href: '/admin/properties/review' },
        { id: 'support', title: 'تذاكر دعم مفتوحة', count: 5, href: '/admin/support' },
        { id: 'escalations', title: 'تذاكر مصعّدة للمشرفين', count: 1, href: '/admin/support' },
        { id: 'closures', title: 'طلبات حذف حساب', count: 1, href: '/admin/account-closure' },
      ],
    } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/analytics') {
    const days = [7, 30, 90].includes(Number(params.period)) ? Number(params.period) : 30;
    const through = new Date();
    const start = through.getTime() - days * 86400000;
    const dailyChart = Array.from({ length: days }, (_, index) => ({
      from: new Date(start + index * 86400000).toISOString(),
      through: new Date(start + (index + 1) * 86400000).toISOString(),
      label: String(index + 1),
      value: 38 + ((index * 17) % 29) + Math.round(index / 3),
    }));
    return {
      ...analyticsData,
      period: { days, from: new Date(start).toISOString(), through: through.toISOString() },
      snapshot_measured_at: through.toISOString(),
      dailyChart,
    } as unknown as T;
  }

  // 3. Users Management
  if (cleanPath === '/api/v1/admin/users') {
    const allUsers = [...usersData.users, ...usersData.suspendedUsers];
    let filtered = allUsers;

    if (params.search) {
      const q = String(params.search).toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.phone && u.phone.includes(q))
      );
    }

    if (params.role) {
      filtered = filtered.filter((u) => u.type === params.role);
    }

    // The API accepts canonical English filters; demo records carry Arabic labels.
    const STATUS_FILTERS: Record<string, string[]> = { active: ['نشط'], suspended: ['موقوف', 'محظور'], banned: ['محظور'], pending: ['قيد المراجعة'] };
    const KYC_FILTERS: Record<string, string> = { verified: 'موثق', pending: 'قيد المراجعة', rejected: 'مرفوض' };
    if (params.status && params.status !== 'all') {
      const wanted = STATUS_FILTERS[String(params.status)] || [String(params.status)];
      filtered = filtered.filter((u) => wanted.includes(u.status));
    }

    if (params.kyc_status && params.kyc_status !== 'all') {
      const wanted = KYC_FILTERS[String(params.kyc_status)] || String(params.kyc_status);
      filtered = filtered.filter((u) => u.kycStatus === wanted);
    }

    const page = Number(params.page) || 1;
    const pageSize = Number(params.page_size) || 10;
    const start = (page - 1) * pageSize;
    const results = filtered.slice(start, start + pageSize);

    return {
      count: filtered.length,
      next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results,
    } as unknown as T;
  }

  // User detail or user actions
  const userActionMatch = cleanPath.match(/^\/api\/v1\/admin\/users\/([^/]+)\/(suspend|unsuspend)$/);
  if (userActionMatch) {
    const action = userActionMatch[2];
    return {
      message: action === 'suspend' ? 'تم إيقاف حساب المستخدم بنجاح' : 'تم إلغاء إيقاف الحساب بنجاح',
    } as unknown as T;
  }

  const userDetailMatch = cleanPath.match(/^\/api\/v1\/admin\/users\/([^/]+)$/);
  if (userDetailMatch) {
    const userId = userDetailMatch[1];
    const allUsers = [...usersData.users, ...usersData.suspendedUsers];
    const user = allUsers.find((u) => u.id === userId) || usersData.users[0];
    return user as unknown as T;
  }

  // 4. Properties Management
  if (cleanPath === '/api/v1/admin/properties/metrics') {
    return propertiesData.metrics as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/properties') {
    let filtered = propertiesData.properties;

    if (params.search) {
      const q = String(params.search).toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.owner.toLowerCase().includes(q)
      );
    }

    const kind = params.property_type_id ?? params.property_type;
    if (kind && kind !== 'all') {
      filtered = filtered.filter((p) => p.type === kind || p.property_type === kind);
    }

    if (params.status && params.status !== 'all') {
      const PROPERTY_STATUS: Record<string, string> = { under_review: 'قيد المراجعة', pending: 'قيد المراجعة', needs_revision: 'تعديل', blocked: 'محظور', approved: 'مقبول', rejected: 'مرفوض' };
      const wanted = PROPERTY_STATUS[String(params.status)] ?? String(params.status);
      filtered = filtered.filter((p) => p.status === wanted);
    }

    const page = Number(params.page) || 1;
    const pageSize = Number(params.page_size) || 10;
    const start = (page - 1) * pageSize;
    const results = filtered.slice(start, start + pageSize);

    return {
      count: filtered.length,
      next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results,
    } as unknown as T;
  }

  const propActionMatch = cleanPath.match(
    /^\/api\/v1\/admin\/properties\/([^/]+)\/(approve|reject|revision)$/
  );
  if (propActionMatch) {
    const action = propActionMatch[2];
    const msg =
      action === 'approve'
        ? 'تمت الموافقة على العقار بنجاح'
        : action === 'reject'
        ? 'تم رفض العقار بنجاح'
        : 'تم إرسال طلب التعديل بنجاح';
    return { message: msg } as unknown as T;
  }

  const propDetailMatch = cleanPath.match(/^\/api\/v1\/admin\/properties\/([^/]+)$/);
  if (propDetailMatch) {
    const propId = propDetailMatch[1];
    const detailsMap = propertiesData.details as unknown as Record<string, PropertyDetail>;
    const detail = detailsMap[propId] || detailsMap['prop-1'];
    const listed = propertiesData.properties.find((p) => p.id === propId);
    const pending = (listed?.status ?? detail.status) === 'قيد المراجعة';
    const enabled = (on: boolean, reason = 'غير متاح لحالة العقار الحالية.') => ({ enabled: on, reason: on ? '' : reason });
    return {
      review_revision: 2, review_version: 'v2', review_snapshot: {}, moderation_blocked: false, moderation_reason: '',
      review_history: pending ? [] : [{ id: `${propId}-h1`, revision: 1, version: 'v1', action: 'approve', reason: 'البيانات والصور مطابقة.', internal_note: '', reviewer: 'سلمى رشدي', created_at: new Date(Date.now() - 86400000).toISOString() }],
      actions: { approve: enabled(pending), request_revision: enabled(pending), reject: enabled(pending), block: enabled(true), unblock: enabled(false, 'العقار غير محظور.') },
      ...(detail as Partial<PropertyDetail>),
      ...(listed ? { id: listed.id, title: listed.title, status: listed.status, status_raw: pending ? 'under_review' : (detail as Partial<PropertyDetail>).status_raw } : {}),
    } as unknown as T;
  }

  // 5. KYC Review
  if (cleanPath === '/api/v1/admin/kyc/metrics') {
    return kycData.metrics as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/kyc') {
    let filtered = kycData.requests;

    if (params.status && params.status !== 'all') {
      filtered = filtered.filter((k) => k.status === params.status || k.statusDisplay === params.status);
    }

    if (params.user_type && params.user_type !== 'all') {
      filtered = filtered.filter((k) => k.type === params.user_type);
    }

    const page = Number(params.page) || 1;
    const pageSize = Number(params.page_size) || 10;
    const start = (page - 1) * pageSize;
    const results = filtered.slice(start, start + pageSize);

    return {
      count: filtered.length,
      next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results,
    } as unknown as T;
  }

  const kycActionMatch = cleanPath.match(/^\/api\/v1\/admin\/kyc\/([^/]+)\/(approve|reject)$/);
  if (kycActionMatch) {
    const action = kycActionMatch[2];
    return {
      message: action === 'approve' ? 'تم توثيق الحساب بنجاح' : 'تم رفض طلب التوثيق بنجاح',
    } as unknown as T;
  }

  const kycDetailMatch = cleanPath.match(/^\/api\/v1\/admin\/kyc\/([^/]+)$/);
  if (kycDetailMatch) {
    const subId = kycDetailMatch[1];
    const detailsMap = kycData.details as unknown as Record<string, KycDetail>;
    const detail = detailsMap[subId] || detailsMap['kyc-1'];
    return detail as unknown as T;
  }

  // 6. Financials
  if (cleanPath === '/api/v1/admin/financials/summary') {
    return financialsData.summary as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/financials/transactions') {
    let filtered = financialsData.transactions;

    if (params.status && params.status !== 'all') {
      filtered = filtered.filter((t) => t.status === params.status);
    }

    if (params.search) {
      const q = String(params.search).toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          t.tenant.toLowerCase().includes(q) ||
          t.landlord.toLowerCase().includes(q)
      );
    }

    const page = Number(params.page) || 1;
    const pageSize = Number(params.page_size) || 10;
    const start = (page - 1) * pageSize;
    const results = filtered.slice(start, start + pageSize);

    return {
      count: filtered.length,
      page,
      per_page: pageSize,
      total_pages: Math.max(1, Math.ceil(filtered.length / pageSize)),
      next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results,
    } as unknown as T;
  }

  // 7. Moderation
  if (cleanPath === '/api/v1/admin/moderation/metrics') {
    return moderationData.metrics as unknown as T;
  }

  const modDeleteMatch = cleanPath.match(/^\/api\/v1\/admin\/moderation\/([^/]+)\/delete$/);
  if (modDeleteMatch) {
    return { message: 'تم حذف المحتوى المخالف بنجاح' } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/moderation') {
    return {
      count: moderationData.items.length,
      next: null,
      previous: null,
      results: moderationData.items,
    } as unknown as T;
  }

  // 8. Support
  if (cleanPath === '/api/v1/admin/support/metrics') {
    return supportData.metrics as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/support') {
    let filtered = supportData.tickets;

    if (params.tab && params.tab !== 'all') {
      filtered = filtered.filter((t) => t.statusRaw === params.tab || t.status === params.tab);
    }

    const page = Number(params.page) || 1;
    const pageSize = Number(params.page_size) || 10;
    const start = (page - 1) * pageSize;
    const results = filtered.slice(start, start + pageSize);

    return {
      count: filtered.length,
      next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results,
    } as unknown as T;
  }

  // 9. Reports
  if (cleanPath === '/api/v1/admin/reports/metrics') {
    return reportsData.metrics as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/reports/overview') {
    return { measured_at: new Date().toISOString(), ...reportsData.overview } as unknown as T;
  }

  const reportActionMatch = cleanPath.match(/^\/api\/v1\/admin\/reports\/([^/]+)\/action$/);
  if (reportActionMatch) {
    return { message: 'تم تنفيذ الإجراء الإداري بنجاح' } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/reports') {
    let filtered = reportsData.reports;

    if (params.id) filtered = filtered.filter((r) => r.id === params.id);
    if (params.status && params.status !== 'all') {
      const REPORT_STATUS: Record<string, string> = { active: 'نشط', suspended: 'موقوف مؤقتاً', banned: 'محظور نهائياً' };
      const wanted = REPORT_STATUS[String(params.status)] ?? String(params.status);
      filtered = filtered.filter((r) => r.status === wanted);
    }

    if (params.automation_level && params.automation_level !== 'all') {
      filtered = filtered.filter(
        (r) => r.automation_level === params.automation_level || r.automationLevelDisplay === params.automation_level
      );
    }

    const page = Number(params.page) || 1;
    const pageSize = Number(params.page_size) || 10;
    const start = (page - 1) * pageSize;
    const results = filtered.slice(start, start + pageSize);

    return {
      count: filtered.length,
      next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results,
    } as unknown as T;
  }

  // 10. Staff & Roles
  if (cleanPath === '/api/v1/admin/staff/roles') {
    return rolesData.roles as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/staff/invite') {
    return { message: 'تم إرسال دعوة الانضمام بنجاح' } as unknown as T;
  }

  const staffDeleteMatch = cleanPath.match(/^\/api\/v1\/admin\/staff\/([^/]+)$/);
  if (staffDeleteMatch && method === 'DELETE') {
    return { message: 'تم حذف المشرف بنجاح' } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/staff') {
    return {
      count: rolesData.staff.length,
      next: null,
      previous: null,
      results: rolesData.staff,
    } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/permissions') {
    if (method === 'PATCH' || method === 'POST') {
      let matrix: unknown = rolesData.permissionsMatrix;
      if (options.body) {
        try {
          matrix = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
        } catch {
          // ignore
        }
      }
      return { message: 'تم تحديث مصفوفة الصلاحيات بنجاح', matrix } as unknown as T;
    }
    return rolesData.permissionsMatrix as unknown as T;
  }

  // 11. System Health & Logs
  if (cleanPath === '/api/v1/admin/system/health') {
    const now = Date.now();
    return {
      metrics: { ...systemData.health.metrics, dbStatus: 'Reachable', dbSub: new Date(now).toISOString() },
      telemetry: {
        state: 'measured',
        measured_at: Math.floor(now / 1000),
        window_seconds: 900,
        requests: 4218,
        server_errors: 3,
        error_rate: 3 / 4218,
        average_ms: 142,
        p95_upper_ms: 380,
        p95_lower_ms: 250,
        release_sha: 'demo-3f9c2a1',
        routes: [
          { route: '/api/v1/properties/', requests: 1840, errors: 1, duration_ms: 118 },
          { route: '/api/v1/auth/login/', requests: 920, errors: 0, duration_ms: 96 },
          { route: '/api/v1/kyc/', requests: 610, errors: 2, duration_ms: 265 },
          { route: '/api/v1/chat/threads/', requests: 548, errors: 0, duration_ms: 134 },
        ],
        memory: { ratio: 0.58, used_bytes: 594 * 1024 * 1024, limit_bytes: 1024 * 1024 * 1024, scope: 'container' },
        runtime: { failures: [] },
        queue: { state: 'measured', pending: 4, oldest_seconds: 12 },
      },
      incidents: [
        { code: 'payments_webhook_timeout', state: 'resolved', occurrences: 3, opened_at: new Date(now - 5 * 3600000).toISOString(), resolved_at: new Date(now - 4 * 3600000).toISOString() },
      ],
      auditLogs: systemData.health.auditLogs,
    } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/system/logs') {
    let filtered = systemData.health.auditLogs;

    if (params.type && params.type !== 'all') {
      filtered = filtered.filter((l) => l.typeBadge === params.type);
    }

    if (params.search) {
      const q = String(params.search).toLowerCase();
      filtered = filtered.filter(
        (l) =>
          l.action.toLowerCase().includes(q) ||
          l.operator.toLowerCase().includes(q) ||
          l.target.toLowerCase().includes(q)
      );
    }

    const page = Number(params.page) || 1;
    const pageSize = Number(params.page_size) || 10;
    const start = (page - 1) * pageSize;
    const results = filtered.slice(start, start + pageSize);

    return {
      count: filtered.length,
      page,
      per_page: pageSize,
      total_pages: Math.max(1, Math.ceil(filtered.length / pageSize)),
      next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null,
      results,
    } as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/system/notifications/send') {
    let bodyData: Record<string, string> = {};
    if (options.body) {
      try {
        bodyData = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body as Record<string, string>);
      } catch {
        // ignore
      }
    }
    const newCampaign = {
      id: `nc-${Date.now()}`,
      title: bodyData.title || 'حملة إشعار جديدة',
      timeAgo: 'الآن',
      body: bodyData.body || '',
      openRate: '0% فتح',
      recipientCount: '2,847 وصل',
    };
    return newCampaign as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/system/notifications') {
    if (params.capabilities) {
      return { audiences: ['all', 'tenants', 'landlords', 'verified'] } as unknown as T;
    }
    const demoStates = ['complete', 'accepted_by_provider', 'complete'];
    return systemData.pushCampaigns.map((campaign, index) => ({ state: demoStates[index % demoStates.length], ...campaign })) as unknown as T;
  }

  // 12. Settings
  if (cleanPath === '/api/v1/admin/settings') {
    if (method === 'POST') {
      if (options.body) {
        try {
          const parsed = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            currentSettings = { ...currentSettings, ...parsed };
          }
        } catch {
          // ignore
        }
      }
      return currentSettings as unknown as T;
    }
    return currentSettings as unknown as T;
  }

  // 13. Demo-only screens (session, staff security, support detail, tours, closures)
  if (cleanPath === '/api/v1/admin/session') {
    return { id: 'demo-admin', role: 'system_owner', email: 'demo@sukoon.app', name: 'Demo administrator' } as unknown as T;
  }

  if (cleanPath.startsWith('/api/v1/auth/security/')) {
    if (method !== 'GET') throw demoOnly('هذا الإجراء الأمني');
    if (cleanPath === '/api/v1/auth/security/totp') {
      return { configured: true, restricted: false, recovery: null, can_document_staff_identity: true,
        initial_setup: { identity_documented: true, available: false, requires_recovery: false } } as unknown as T;
    }
    if (cleanPath === '/api/v1/auth/security/totp/review') {
      return { results: [{ id: 'rec-1', revision: 1, status: 'pending', reason: 'فقدت هاتفي القديم وتطبيق التحقق كان عليه.', decision_reason: '', created_at: ago(240), completed_at: null, review_available: true,
        email: 'salma@sukoon.app', identity_reference: 'HR-2291', known_channel_reference: 'هاتف العمل المسجل', decisions: [] }] } as unknown as T;
    }
    if (cleanPath === '/api/v1/auth/security/totp/staff-identities') {
      return { results: [
        { user_id: 'staff-karim', email: 'karim@sukoon.app', name: 'كريم فاروق', documented: false, configured: false, recovery_pending: false, identity_reference: '', known_channel_reference: '' },
        { user_id: 'staff-dina', email: 'dina@sukoon.app', name: 'دينا حسام', documented: true, configured: true, recovery_pending: false, identity_reference: 'HR-2304', known_channel_reference: 'هاتف العمل المسجل' },
      ] } as unknown as T;
    }
  }

  if (cleanPath === '/api/v1/admin/support/team') {
    return { results: DEMO_TEAM } as unknown as T;
  }

  if (/^\/api\/v1\/admin\/support\/[^/]+\/receipts\/[^/]+$/.test(cleanPath)) {
    return { status: 'absent_final' } as unknown as T;
  }

  const supportDetailMatch = cleanPath.match(/^\/api\/v1\/admin\/support\/([^/]+)$/);
  if (supportDetailMatch) {
    const id = decodeURIComponent(supportDetailMatch[1]);
    const ticket = demoTicket(id);
    if (method === 'POST') {
      let body: Record<string, unknown> = {};
      try { body = typeof options.body === 'string' ? JSON.parse(options.body) : ((options.body as Record<string, unknown>) ?? {}); } catch { /* ignore */ }
      if (Number(body.expected_revision) !== ticket.revision) throw new Error('تغيّرت التذكرة. حدّثها قبل المتابعة.');
      applySupportCommand(ticket, body);
      return { ticket_id: id, revision: ticket.revision } as unknown as T;
    }
    return structuredClone(ticket) as unknown as T;
  }

  if (cleanPath === '/api/v1/admin/virtual-tours/reviews') {
    const state = String(params.state ?? 'pending');
    const items = demoTourList().filter((tour) => state === 'all' || tour.review_state === state);
    return { items, count: items.length, page: Number(params.page) || 1, has_next: false } as unknown as T;
  }

  const tourDetailMatch = cleanPath.match(/^\/api\/v1\/admin\/virtual-tours\/reviews\/([^/]+)$/);
  if (tourDetailMatch) {
    demoTourList();
    const tour = demoTours.get(tourDetailMatch[1]);
    if (!tour) throw new Error('الإصدار غير موجود.');
    return structuredClone(tour) as unknown as T;
  }

  if (cleanPath.includes('/virtual-tours/') && cleanPath.endsWith('/viewer-sessions')) {
    throw demoOnly('معاينة الجولة');
  }

  const tourDecisionMatch = cleanPath.match(/\/revisions\/([^/]+)\/review-decisions$/);
  if (tourDecisionMatch && method === 'POST') {
    demoTourList();
    const tour = demoTours.get(tourDecisionMatch[1]);
    let body: Record<string, unknown> = {};
    try { body = typeof options.body === 'string' ? JSON.parse(options.body) : ((options.body as Record<string, unknown>) ?? {}); } catch { /* ignore */ }
    if (tour) {
      tour.review_state = String(body.decision);
      tour.can_review = false;
      tour.review_blocker = 'صدر قرار لهذا الإصدار بالفعل.';
      (tour.history as unknown[]).unshift({ decision: body.decision, reason: body.reason, public_reason: body.public_reason, source_hash: tour.source_hash, created_at: new Date().toISOString() });
    }
    return {} as T;
  }

  if (cleanPath === '/api/v1/auth/account-closure/review') {
    const history = String(params.history) === 'true';
    return { results: DEMO_CLOSURES.filter((item) => item.active !== history), total_pages: 1 } as unknown as T;
  }

  const closureDetailMatch = cleanPath.match(/^\/api\/v1\/auth\/account-closure\/([^/]+)\/review$/);
  if (closureDetailMatch) {
    if (method !== 'GET') throw demoOnly('قرار حذف الحساب');
    const item = DEMO_CLOSURES.find((closure) => closure.id === decodeURIComponent(closureDetailMatch[1]));
    if (!item) throw new Error('الطلب غير موجود.');
    return structuredClone(item) as unknown as T;
  }

  // Fallback generic response
  console.warn(`[MockAPI] No specific handler for "${cleanPath}" [${method}], returning empty payload`);
  return {} as T;
}
