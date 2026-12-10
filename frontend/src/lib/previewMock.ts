import {
  AdminActionLogItem,
  AdminTicketItem,
  AdminTicketsResponse,
  AdminUserRecord,
  AdminUsersResponse,
  CommunityOverviewResponse,
  Finance2YearsResponse,
  Finance7DaysResponse,
  FinanceDayDetailResponse,
  HistoryDayDetailResponse,
  HistoryOverviewResponse,
  HourlyDayResponse,
  HourlyOverviewResponse,
  ProfileResponse,
  Routine,
  RoutineDayOverride,
  SupportMessageItem,
  TodayResponse,
  WeeklyResponse,
} from './types';
import { THAI_DAY_FULL_BY_INDEX } from './constants';
import { getTimezoneClockInfo, shiftDateStr } from './thaiDate';

const STORAGE_KEY = 'my-routine-local-preview-v7';

interface MockOverride extends RoutineDayOverride {
  routineId: string;
  logDate: string;
}

interface MockHourlySlot {
  id: string;
  logDate: string;
  timezone: string;
  hour: number;
  activity: string;
  isDone: boolean;
  tag: string | null;
  color: string;
  incomeAmount: number;
  expenseAmount: number;
  financeNote: string | null;
  updatedAt: string;
}

interface MockLog {
  id: string;
  routineId: string | null;
  logDate: string;
  status: 'COMPLETED' | 'SKIPPED';
  note: string | null;
  titleSnapshot: string;
  categorySnapshot: string;
  colorSnapshot: string;
  iconSnapshot: string;
  startTimeSnapshot: string;
  endTimeSnapshot: string;
  completedAt: string;
}

interface PreviewState {
  routines: Routine[];
  overrides: MockOverride[];
  logs: MockLog[];
  hourlySlots: MockHourlySlot[];
  adminUsers: AdminUserRecord[];
  adminActions: AdminActionLogItem[];
  tickets: AdminTicketItem[];
  supportMessages: SupportMessageItem[];
  displayName: string;
  avatarUrl: string | null;
  pushDevicesCount: number;
  timezone: string;
  lineNotifyEnabled: boolean;
  lineMorningDigestEnabled: boolean;
  lineDigestTime: string;
}

function minsToHHMM(total: number): string {
  const n = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

function hhmmToMins(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatDate(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function getDuration(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return e >= s ? e - s : 1440 - s + e;
}

function buildInitialState(): PreviewState {
  const now = new Date();
  const iso = now.toISOString();
  const routines: Routine[] = [
    {
      id: '11111111-1111-4111-8111-111111111101',
      userId: 'preview-user',
      title: 'ดื่มน้ำ & เตรียมตัวก่อนเริ่มวัน',
      description: null,
      cueText: 'ทันทีที่ตื่นนอนและล้างหน้าเสร็จ',
      category: 'สุขภาพ',
      color: '#06b6d4',
      icon: 'droplets',
      startTime: '07:30',
      endTime: '08:00',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      notifyEnabled: true,
      defaultNotifyTime: null,
      notifyBeforeMinutes: 5,
      followUpEnabled: true,
      followUpAfterMinutes: 15,
      lineNotifyEnabled: true,
      isArchived: false,
      sortOrder: 0,
      createdAt: iso,
      updatedAt: iso,
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      userId: 'preview-user',
      title: 'เรียนหนังสือ / โฟกัสวิชาหลัก',
      description: null,
      cueText: 'นั่งโต๊ะเปิดโน้ตบุ๊กแล้วปิดเสียงมือถือ',
      category: 'เรียน',
      color: '#6366f1',
      icon: 'book-open',
      startTime: '09:00',
      endTime: '11:30',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      notifyEnabled: true,
      defaultNotifyTime: null,
      notifyBeforeMinutes: 10,
      followUpEnabled: true,
      followUpAfterMinutes: 15,
      lineNotifyEnabled: true,
      isArchived: false,
      sortOrder: 1,
      createdAt: iso,
      updatedAt: iso,
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      userId: 'preview-user',
      title: 'ออกกำลังกาย / เดินยืดเส้น',
      description: null,
      cueText: 'หลังเลิกเรียน เปลี่ยนรองเท้าทันที',
      category: 'ออกกำลังกาย',
      color: '#10b981',
      icon: 'dumbbell',
      startTime: '17:30',
      endTime: '18:15',
      daysOfWeek: [1, 3, 4, 5, 6],
      notifyEnabled: true,
      defaultNotifyTime: null,
      notifyBeforeMinutes: 15,
      followUpEnabled: true,
      followUpAfterMinutes: 15,
      lineNotifyEnabled: true,
      isArchived: false,
      sortOrder: 2,
      createdAt: iso,
      updatedAt: iso,
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      userId: 'preview-user',
      title: 'อ่านภาษาอังกฤษ / ทบทวนศัพท์',
      description: null,
      cueText: 'หลังอาบน้ำตอนเย็น ก่อนเปิดโซเชียล',
      category: 'ภาษา',
      color: '#f59e0b',
      icon: 'languages',
      startTime: '20:30',
      endTime: '21:15',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      notifyEnabled: true,
      defaultNotifyTime: null,
      notifyBeforeMinutes: 5,
      followUpEnabled: true,
      followUpAfterMinutes: 15,
      lineNotifyEnabled: true,
      isArchived: false,
      sortOrder: 3,
      createdAt: iso,
      updatedAt: iso,
    },
  ];

  // Seed realistic history logs across the current month + last month (including day 17!)
  const logs: MockLog[] = [];
  const todayStr = formatDate(now);
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const prevMonthDate = new Date(year, now.getMonth() - 1, 17);
  const day17Prev = formatDate(prevMonthDate);
  const day17Curr = `${year}-${String(month).padStart(2, '0')}-17`;

  const addLog = (dateStr: string, r: Routine, status: 'COMPLETED' | 'SKIPPED', note: string | null = null) => {
    logs.push({
      id: `log-${dateStr}-${r.id}`,
      routineId: r.id,
      logDate: dateStr,
      status,
      note,
      titleSnapshot: r.title,
      categorySnapshot: r.category,
      colorSnapshot: r.color,
      iconSnapshot: r.icon,
      startTimeSnapshot: r.startTime,
      endTimeSnapshot: r.endTime,
      completedAt: new Date().toISOString(),
    });
  };

  // Today: first item completed
  addLog(todayStr, routines[0], 'COMPLETED', 'ตื่นตรงเวลา สดชื่นมาก');

  // Previous 5 days
  for (let delta = 1; delta <= 5; delta++) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - delta);
    const dStr = formatDate(dt);
    routines.forEach((r, idx) => {
      if (delta === 2 && idx === 3) {
        addLog(dStr, r, 'SKIPPED', 'ติดธุระกลับบ้านดึก');
      } else if (delta !== 4 || idx < 2) {
        addLog(dStr, r, 'COMPLETED', idx === 1 ? 'สรุปเลกเชอร์ครบ' : null);
      }
    });
  }

  // Day 17 of previous month (and current month if not future) so user can test clicking "17" immediately!
  addLog(day17Prev, routines[0], 'COMPLETED', null);
  addLog(day17Prev, routines[1], 'COMPLETED', 'อ่านจบ 2 บทก่อนสอบ');
  addLog(day17Prev, routines[3], 'COMPLETED', 'ท่องศัพท์ได้ 30 คำ');
  if (day17Curr <= todayStr && day17Curr !== todayStr) {
    addLog(day17Curr, routines[0], 'COMPLETED', null);
    addLog(day17Curr, routines[1], 'COMPLETED', 'ทบทวนบทเรียนวันที่ 17');
  }

  // Seed realistic 24-hour slots + income/expense in Asia/Bangkok (7 days + 2 years!)
  const hourlySlots: MockHourlySlot[] = [];
  const addHour = (
    dateStr: string,
    timezone: string,
    hour: number,
    activity: string,
    isDone: boolean,
    tag: string | null = null,
    color = '#6366f1',
    incomeAmount = 0,
    expenseAmount = 0,
    financeNote: string | null = null
  ) => {
    hourlySlots.push({
      id: `hs-${dateStr}-${timezone}-${hour}`,
      logDate: dateStr,
      timezone,
      hour,
      activity,
      isDone,
      tag,
      color,
      incomeAmount,
      expenseAmount,
      financeNote,
      updatedAt: iso,
    });
  };

  const bkkToday = getTimezoneClockInfo('Asia/Bangkok', now).dateStr;
  const bkkYesterday = shiftDateStr(bkkToday, -1);

  addHour(bkkToday, 'Asia/Bangkok', 7, 'ตื่นนอน ดื่มน้ำ อาบน้ำเตรียมตัว', true, 'พักผ่อน', '#06b6d4', 0, 55, 'กาแฟ + ขนมปัง');
  addHour(bkkToday, 'Asia/Bangkok', 9, 'เรียนวิชาหลักและจดสรุปเลกเชอร์', true, 'เรียนหนังสือ', '#6366f1', 500, 0, 'รับค่าขนม/งานพิเศษ');
  addHour(bkkToday, 'Asia/Bangkok', 12, 'พักเที่ยงทานข้าวกับเพื่อน', true, 'กินข้าว', '#f97316', 0, 85, 'ข้าวมันไก่ + น้ำ');
  addHour(bkkToday, 'Asia/Bangkok', 13, 'ทำโปรเจกต์และทบทวนโค้ด', false, 'ทำงาน/โปรเจกต์', '#0ea5e9');
  addHour(bkkToday, 'Asia/Bangkok', 20, 'อ่านภาษาอังกฤษ 30 นาที + ท่องศัพท์', false, 'อ่านอังกฤษ', '#f59e0b');

  addHour(bkkYesterday, 'Asia/Bangkok', 8, 'กินข้าวเช้า + เตรียมชีทเรียน', true, 'กินข้าว', '#f97316', 0, 60, 'โจ๊ก + น้ำเต้าหู้');
  addHour(bkkYesterday, 'Asia/Bangkok', 10, 'เข้าคลาสและทำแบบฝึกหัด', true, 'เรียนหนังสือ', '#6366f1', 350, 0, 'สอนพิเศษเพื่อน');
  addHour(bkkYesterday, 'Asia/Bangkok', 17, 'วิ่งออกกำลังกาย 40 นาที', true, 'ออกกำลังกาย', '#10b981', 0, 40, 'น้ำเกลือแร่');
  addHour(bkkYesterday, 'Asia/Bangkok', 21, 'อ่านหนังสือเตรียมสอบ', true, 'เรียนหนังสือ', '#6366f1', 0, 120, 'สั่งข้าวเย็น');

  const sevenDaySamples = [
    { delta: -2, inc: 600, exp: 185, incNote: 'ฟรีแลนซ์ออกแบบ', expNote: 'อาหาร + ค่ารถ' },
    { delta: -3, inc: 200, exp: 260, incNote: 'ขายของมือสอง', expNote: 'ซื้อหนังสือ + กาแฟ' },
    { delta: -4, inc: 450, exp: 140, incNote: 'งานพาร์ทไทม์', expNote: 'ค่าข้าว 2 มื้อ' },
    { delta: -5, inc: 0, exp: 210, incNote: '', expNote: 'กินชาบูกับเพื่อน' },
    { delta: -6, inc: 900, exp: 320, incNote: 'รับค่าโปรเจกต์', expNote: 'เติมเน็ต + ของใช้' },
  ];
  for (const s of sevenDaySamples) {
    const dStr = shiftDateStr(bkkToday, s.delta);
    if (s.inc > 0) addHour(dStr, 'Asia/Bangkok', 11, s.incNote, true, 'ทำงาน/โปรเจกต์', '#0ea5e9', s.inc, 0, s.incNote);
    if (s.exp > 0) addHour(dStr, 'Asia/Bangkok', 18, s.expNote, true, 'กินข้าว', '#f97316', 0, s.exp, s.expNote);
  }

  // Day 17 sample in previous month so user can immediately click month -> 17!
  addHour(day17Prev, 'Asia/Bangkok', 9, 'ทบทวนบทที่ 1-3 ก่อนสอบกลางภาค', true, 'เรียนหนังสือ', '#6366f1', 1200, 0, 'เงินรายสัปดาห์');
  addHour(day17Prev, 'Asia/Bangkok', 14, 'ทำโจทย์ภาษาอังกฤษ 2 ชุด', true, 'อ่านอังกฤษ', '#f59e0b', 0, 145, 'กาแฟ + ขนม');
  addHour(day17Prev, 'Asia/Bangkok', 18, 'ออกกำลังกายยืดเส้น + เดินเร็ว', true, 'ออกกำลังกาย', '#10b981', 0, 95, 'ข้าวเย็น');
  addHour(day17Prev, 'Asia/Bangkok', 23, 'เข้านอนตรงเวลา', true, 'นอนหลับ', '#8b5cf6');

  // Seed historical months across 2 years (currentYear and currentYear - 1) so the 2-year graph shines!
  const currYr = now.getFullYear();
  const prevYr = currYr - 1;
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    addHour(`${prevYr}-${mm}-15`, 'Asia/Bangkok', 10, 'สรุปรายรับเดือนนี้', true, 'ทำงาน/โปรเจกต์', '#0ea5e9', 4200 + (m % 4) * 850, 0, 'รายรับรวมช่วงกลางเดือน');
    addHour(`${prevYr}-${mm}-17`, 'Asia/Bangkok', 19, 'ค่าใช้จ่ายประจำเดือน', true, 'กินข้าว', '#f97316', 0, 2600 + (m % 5) * 420, 'ค่าอาหาร + เดินทาง');
    if (m < now.getMonth()) {
      addHour(`${currYr}-${mm}-12`, 'Asia/Bangkok', 10, 'รายรับประจำเดือน', true, 'ทำงาน/โปรเจกต์', '#0ea5e9', 4800 + (m % 3) * 950, 0, 'ค่าขนม + งานเสริม');
      addHour(`${currYr}-${mm}-17`, 'Asia/Bangkok', 18, 'ค่าใช้จ่ายวันที่ 17', true, 'กินข้าว', '#f97316', 0, 2900 + (m % 4) * 480, 'ค่าใช้จ่ายทั่วไป');
    }
  }

  // Sample in Asia/Tokyo to demonstrate Timezone-locked history
  const tokyoToday = getTimezoneClockInfo('Asia/Tokyo', now).dateStr;
  addHour(tokyoToday, 'Asia/Tokyo', 9, 'เช็กตารางเวลาตามโซนญี่ปุ่น (JST)', true, 'เรียนหนังสือ', '#6366f1');

  const adminUsers: AdminUserRecord[] = [
    {
      id: 'preview-member',
      email: 'demo@myroutine.app',
      displayName: 'ผู้ทดลองใช้งาน',
      avatarUrl: null,
      fullName: 'ผู้ทดลองใช้งาน (Demo)',
      contactInfo: '-',
      registerReason: 'ทดลองใช้งานระบบ',
      role: 'USER',
      isActive: true,
      isOnline: true,
      lastSeenAt: iso,
      disabledAt: null,
      disabledReason: null,
      signupIp: '127.0.0.1',
      signupUserAgent: 'Browser / Demo',
      timezone: 'Asia/Bangkok',
      lineLinked: false,
      createdAt: new Date(Date.now() - 14 * 86400000).toISOString(),
      counts: { routines: 4, hourlySlots: 12, dailyLogs: 18 },
    },
    {
      id: 'preview-friend-1',
      email: 'min.friend@example.com',
      displayName: 'มิน',
      avatarUrl: null,
      fullName: 'มินตรา สุขใจ',
      contactInfo: 'LINE: min_study / 089-123-4567',
      registerReason: 'เพื่อนในเซกชันเดียวกัน',
      role: 'USER',
      isActive: true,
      isOnline: true,
      lastSeenAt: new Date(Date.now() - 40_000).toISOString(),
      disabledAt: null,
      disabledReason: null,
      signupIp: '184.22.11.8',
      signupUserAgent: 'Safari / iPadOS',
      timezone: 'Asia/Bangkok',
      lineLinked: true,
      createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      counts: { routines: 5, hourlySlots: 20, dailyLogs: 9 },
    },
    {
      id: 'preview-friend-2',
      email: 'boss.dev@example.com',
      displayName: 'บอส',
      avatarUrl: null,
      fullName: 'ธนกร วงศ์ดี',
      contactInfo: 'LINE: boss_th',
      registerReason: 'เพื่อนกลุ่มโปรเจกต์',
      role: 'USER',
      isActive: true,
      isOnline: false,
      lastSeenAt: new Date(Date.now() - 45 * 60_000).toISOString(),
      disabledAt: null,
      disabledReason: null,
      signupIp: '171.96.44.12',
      signupUserAgent: 'Chrome / Android',
      timezone: 'Asia/Tokyo',
      lineLinked: false,
      createdAt: new Date(Date.now() - 1 * 86400000).toISOString(),
      counts: { routines: 3, hourlySlots: 7, dailyLogs: 4 },
    },
    {
      id: 'preview-stranger-1',
      email: 'unknown99@mail.com',
      displayName: 'guest99',
      avatarUrl: null,
      fullName: 'ไม่ระบุชื่อจริง',
      contactInfo: '-',
      registerReason: 'เจอลิงก์มาจากกลุ่มอื่น',
      role: 'USER',
      isActive: false,
      isOnline: false,
      lastSeenAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
      disabledAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
      disabledReason: 'ไม่ได้รับอนุญาตให้ใช้งาน',
      signupIp: '49.228.91.5',
      signupUserAgent: 'Chrome / Windows',
      timezone: 'Asia/Bangkok',
      lineLinked: false,
      createdAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
      counts: { routines: 0, hourlySlots: 0, dailyLogs: 0 },
    },
  ];

  const adminActions: AdminActionLogItem[] = [
    {
      id: 'act-1',
      adminName: 'เจ้าของเว็บ (Admin)',
      actionType: 'BAN_USER',
      targetDisplayName: 'guest99',
      summary: 'ระงับบัญชีผู้ใช้ "guest99"',
      detail: 'ไม่ได้รับอนุญาตให้ใช้งาน',
      createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    },
    {
      id: 'act-2',
      adminName: 'เจ้าของเว็บ (Admin)',
      actionType: 'RESOLVE_TICKET',
      targetDisplayName: 'มิน',
      summary: 'แก้ไขปัญหา "แจ้งเตือนบน iPad ไม่เด้ง" ของ มิน เรียบร้อยแล้ว',
      detail: 'เพิ่มคู่มือ Add to Home Screen และปรับ Web Push ให้รองรับ iPadOS เรียบร้อยแล้วครับ',
      createdAt: new Date(Date.now() - 18 * 3600_000).toISOString(),
    },
  ];

  const tickets: AdminTicketItem[] = [
    {
      id: 'ticket-1',
      category: 'ปัญหาการแจ้งเตือน LINE/Push',
      subject: 'อยากให้ปรับเวลาเตือน LINE เฉพาะวันที่ติดธุระได้',
      message: 'บางวันเรียนเสริมเลยไม่ว่างเวลาเดิม อยากกดเลื่อนแจ้งเตือนเฉพาะวันนั้นได้ครับ',
      status: 'OPEN',
      adminReply: null,
      repliedByName: null,
      repliedAt: null,
      createdAt: new Date(Date.now() - 50 * 60_000).toISOString(),
      sender: {
        id: 'preview-friend-1',
        displayName: 'มิน',
        fullName: 'มินตรา สุขใจ',
        email: 'min.friend@example.com',
        contactInfo: 'LINE: min_study / 089-123-4567',
        isActive: true,
        isOnline: true,
      },
    },
    {
      id: 'ticket-2',
      category: 'แจ้งบั๊ก / เว็บมีปัญหา',
      subject: 'แจ้งเตือนบน iPad ไม่เด้ง',
      message: 'เปิดบน Safari iPad แล้วกดเปิดแจ้งเตือนไม่ได้ครับ',
      status: 'RESOLVED',
      adminReply: 'เราได้แก้ไขและเพิ่มคำแนะนำการกด Add to Home Screen บน iPad/iPhone ให้เรียบร้อยแล้วครับ ลองเพิ่มลงหน้าจอโฮมแล้วเปิดแจ้งเตือนใหม่ได้เลย!',
      repliedByName: 'เจ้าของเว็บ (Admin)',
      repliedAt: new Date(Date.now() - 18 * 3600_000).toISOString(),
      createdAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
      sender: {
        id: 'preview-admin',
        displayName: 'เจ้าของเว็บ (Admin)',
        fullName: 'ผู้ดูแลระบบหลัก',
        email: 'admin@myroutine.local',
        contactInfo: 'LINE: @owner',
        isActive: true,
        isOnline: true,
      },
    },
  ];

  return {
    routines,
    overrides: [],
    logs,
    hourlySlots,
    adminUsers,
    adminActions,
    tickets,
    supportMessages: [
      {
        id: 'sup-demo-1',
        userId: 'preview-friend-1',
        displayName: 'มิน',
        avatarUrl: null,
        role: 'USER',
        message: 'เว็บใช้ง่ายมากเลยครับ โดยเฉพาะตาราง 24 ชม. กับกราฟรายรับรายจ่าย สู้ๆ นะครับ รอเวอร์ชันแอปในอนาคตเลย!',
        imageUrl: null,
        isMine: false,
        createdAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
      },
      {
        id: 'sup-demo-2',
        userId: 'preview-friend-2',
        displayName: 'บอส',
        avatarUrl: null,
        role: 'USER',
        message: 'เป็นกำลังใจให้พัฒนาต่อไปนะครับ เดี๋ยวช่วยแชร์ให้เพื่อนในเซกชันใช้ด้วย!',
        imageUrl: null,
        isMine: false,
        createdAt: new Date(Date.now() - 18 * 3600_000).toISOString(),
      },
    ],
    displayName: 'ผู้ทดลองใช้งาน',
    avatarUrl: null,
    pushDevicesCount: 0,
    timezone: 'Asia/Bangkok',
    lineNotifyEnabled: true,
    lineMorningDigestEnabled: false,
    lineDigestTime: '07:00',
  };
}

function loadState(): PreviewState {
  if (typeof window === 'undefined') return buildInitialState();
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const init = buildInitialState();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
    return init;
  }
  try {
    return JSON.parse(raw) as PreviewState;
  } catch {
    return buildInitialState();
  }
}

function saveState(state: PreviewState) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
}

export function isLocalPreviewActive(): boolean {
  if (typeof window === 'undefined') return false;
  return window.sessionStorage.getItem('my-routine-preview') === '1';
}

export async function handlePreviewApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const url = new URL(path, 'http://localhost');
  const pathname = url.pathname;
  const state = loadState();
  const now = new Date();
  const todayStr = formatDate(now);
  const todayDow = now.getDay();

  // Routines Today (with Per-Day Overrides & Standard Fallback)
  if (pathname === '/api/routines/today' && method === 'GET') {
    const reqTz = url.searchParams.get('timezone') || state.timezone || 'Asia/Bangkok';
    const localClock = getTimezoneClockInfo(reqTz, now);
    const activeDate = localClock.dateStr;
    const activeDow = localClock.dayOfWeek;
    const active = state.routines.filter((r) => !r.isArchived && r.daysOfWeek.includes(activeDow));
    const overrides = state.overrides || [];

    const items = active
      .map((r) => {
        const log = state.logs.find((l) => l.routineId === r.id && l.logDate === activeDate);
        const ov = overrides.find((o) => o.routineId === r.id && o.logDate === activeDate);
        const standardNotifyTime =
          r.defaultNotifyTime || minsToHHMM(hhmmToMins(r.startTime) - r.notifyBeforeMinutes);
        const effectiveTitle = ov?.overrideTitle || r.title;
        const effectiveStartTime = ov?.overrideStartTime || r.startTime;
        const effectiveEndTime = ov?.overrideEndTime || r.endTime;
        const effectiveNotifyEnabled =
          ov?.overrideNotifyEnabled !== undefined && ov.overrideNotifyEnabled !== null
            ? ov.overrideNotifyEnabled
            : r.notifyEnabled;
        const effectiveLineNotifyEnabled =
          ov?.overrideLineNotifyEnabled !== undefined && ov.overrideLineNotifyEnabled !== null
            ? ov.overrideLineNotifyEnabled
            : r.lineNotifyEnabled;
        const effectiveNotifyTime = ov?.overrideNotifyTime
          ? ov.overrideNotifyTime
          : ov?.overrideStartTime
            ? minsToHHMM(hhmmToMins(ov.overrideStartTime) - r.notifyBeforeMinutes)
            : standardNotifyTime;

        return {
          ...r,
          standardNotifyTime,
          effectiveTitle,
          effectiveStartTime,
          effectiveEndTime,
          effectiveNotifyTime,
          effectiveNotifyEnabled,
          effectiveLineNotifyEnabled,
          isOverriddenToday: Boolean(ov),
          isCancelled: ov?.isCancelled ?? false,
          override: ov || null,
          durationMinutes: getDuration(effectiveStartTime, effectiveEndTime),
          log: log
            ? { id: log.id, status: log.status, note: log.note, completedAt: log.completedAt }
            : null,
        };
      })
      .sort((a, b) => a.effectiveStartTime.localeCompare(b.effectiveStartTime));

    const activeItems = items.filter((i) => !i.isCancelled);
    const completedCount = activeItems.filter((i) => i.log?.status === 'COMPLETED').length;
    const skippedCount = activeItems.filter((i) => i.log?.status === 'SKIPPED').length;
    const totalCount = activeItems.length;
    const eff = Math.max(0, totalCount - skippedCount);
    const res: TodayResponse = {
      date: activeDate,
      year: localClock.year,
      month: localClock.month,
      day: localClock.day,
      dayOfWeek: activeDow,
      dayNameThai: THAI_DAY_FULL_BY_INDEX[activeDow],
      timezone: reqTz,
      currentMinutes: localClock.hour * 60 + localClock.minute,
      summary: {
        totalCount,
        completedCount,
        skippedCount,
        pendingCount: totalCount - completedCount - skippedCount,
        progressPct: totalCount === 0 ? 0 : eff === 0 ? 100 : Math.round((completedCount / eff) * 100),
      },
      stats: {
        currentStreak: 5,
        bestStreak: 9,
        consistency7d: 82,
        consistency30d: 78,
        totalCompletedAllTime: state.logs.filter((l) => l.status === 'COMPLETED').length,
      },
      items,
    };
    return res as T;
  }

  // Weekly
  if (pathname === '/api/routines/weekly' && method === 'GET') {
    const active = state.routines.filter((r) => !r.isArchived);
    const res: WeeklyResponse = {
      todayDayOfWeek: todayDow,
      days: [1, 2, 3, 4, 5, 6, 0].map((dow) => {
        const dayItems = active
          .filter((r) => r.daysOfWeek.includes(dow))
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .map((r) => ({ ...r, durationMinutes: getDuration(r.startTime, r.endTime) }));
        return {
          dayOfWeek: dow,
          dayNameThai: THAI_DAY_FULL_BY_INDEX[dow],
          isToday: dow === todayDow,
          count: dayItems.length,
          totalMinutes: dayItems.reduce((s, i) => s + i.durationMinutes, 0),
          items: dayItems,
        };
      }),
    };
    return res as T;
  }

  // Routines CRUD
  if (pathname === '/api/routines' && method === 'GET') {
    const includeArchived = url.searchParams.get('includeArchived') === 'true';
    const routines = state.routines.filter((r) => includeArchived || !r.isArchived);
    return { routines } as T;
  }

  if (pathname === '/api/routines' && method === 'POST') {
    const newRoutine: Routine = {
      id: `preview-${Date.now()}`,
      userId: 'preview-user',
      title: body.title,
      description: body.description || null,
      cueText: body.cueText || null,
      category: body.category || 'ทั่วไป',
      color: body.color || '#6366f1',
      icon: body.icon || 'sparkles',
      startTime: body.startTime,
      endTime: body.endTime,
      daysOfWeek: body.daysOfWeek,
      notifyEnabled: body.notifyEnabled ?? true,
      defaultNotifyTime: body.defaultNotifyTime || null,
      notifyBeforeMinutes: body.notifyBeforeMinutes ?? 5,
      followUpEnabled: body.followUpEnabled ?? true,
      followUpAfterMinutes: body.followUpAfterMinutes ?? 15,
      lineNotifyEnabled: body.lineNotifyEnabled ?? true,
      isArchived: false,
      sortOrder: state.routines.length,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.routines.push(newRoutine);
    saveState(state);
    return { routine: newRoutine, overlaps: [] } as T;
  }

  if (pathname.startsWith('/api/routines/') && pathname.endsWith('/today-override') && method === 'PUT') {
    const routineId = pathname.split('/')[3];
    const tz = body.timezone || state.timezone || 'Asia/Bangkok';
    const logDate = body.logDate || getTimezoneClockInfo(tz, now).dateStr;
    if (!state.overrides) state.overrides = [];
    const idx = state.overrides.findIndex((o) => o.routineId === routineId && o.logDate === logDate);
    const nextOv: MockOverride = {
      id: idx >= 0 ? state.overrides[idx].id : `ov-${Date.now()}`,
      routineId,
      logDate,
      overrideTitle: body.overrideTitle ?? null,
      overrideStartTime: body.overrideStartTime ?? null,
      overrideEndTime: body.overrideEndTime ?? null,
      overrideNotifyTime: body.overrideNotifyTime ?? null,
      overrideNotifyEnabled: body.overrideNotifyEnabled ?? null,
      overrideLineNotifyEnabled: body.overrideLineNotifyEnabled ?? null,
      isCancelled: body.isCancelled ?? false,
    };
    if (idx >= 0) state.overrides[idx] = nextOv;
    else state.overrides.push(nextOv);
    saveState(state);
    return { message: 'ปรับเวลากิจกรรมและแจ้งเตือนเฉพาะวันนี้เรียบร้อยแล้ว', override: nextOv } as T;
  }

  if (pathname.startsWith('/api/routines/') && pathname.endsWith('/today-override') && method === 'DELETE') {
    const routineId = pathname.split('/')[3];
    const reqDate = url.searchParams.get('date') || todayStr;
    state.overrides = (state.overrides || []).filter(
      (o) => !(o.routineId === routineId && o.logDate === reqDate)
    );
    saveState(state);
    return { message: 'รีเซ็ตกลับเป็นเวลามาตรฐานเรียบร้อยแล้ว' } as T;
  }

  if (pathname.startsWith('/api/routines/') && pathname.endsWith('/archive') && method === 'POST') {
    const id = pathname.split('/')[3];
    const target = state.routines.find((r) => r.id === id);
    if (target) {
      target.isArchived = !target.isArchived;
      saveState(state);
    }
    return { routine: target, message: target?.isArchived ? 'พักกิจกรรมชั่วคราวแล้ว' : 'เปิดใช้งานอีกครั้งแล้ว' } as T;
  }

  if (pathname.startsWith('/api/routines/') && method === 'PATCH') {
    const id = pathname.split('/')[3];
    const idx = state.routines.findIndex((r) => r.id === id);
    if (idx >= 0) {
      state.routines[idx] = { ...state.routines[idx], ...body, updatedAt: new Date().toISOString() };
      saveState(state);
      return { routine: state.routines[idx], overlaps: [] } as T;
    }
  }

  if (pathname.startsWith('/api/routines/') && method === 'DELETE') {
    const id = pathname.split('/')[3];
    state.routines = state.routines.filter((r) => r.id !== id);
    state.logs = state.logs.map((l) => (l.routineId === id ? { ...l, routineId: null } : l));
    saveState(state);
    return { message: 'ลบกิจกรรมเรียบร้อยแล้ว (ประวัติย้อนหลังยังอยู่ครบ)' } as T;
  }

  // Toggle Log
  if (pathname === '/api/logs/toggle' && method === 'POST') {
    const { routineId, logDate = todayStr, status, note } = body;
    const routine = state.routines.find((r) => r.id === routineId);
    const existingIdx = state.logs.findIndex(
      (l) => l.routineId === routineId && l.logDate === logDate
    );

    if (status === 'UNCHECKED') {
      if (existingIdx >= 0) state.logs.splice(existingIdx, 1);
      saveState(state);
      return { status: 'UNCHECKED', logDate, routineId, log: null } as T;
    }

    if (existingIdx >= 0) {
      state.logs[existingIdx] = {
        ...state.logs[existingIdx],
        status,
        note: note !== undefined ? note : state.logs[existingIdx].note,
        completedAt: new Date().toISOString(),
      };
      saveState(state);
      return { status, logDate, routineId, log: state.logs[existingIdx] } as T;
    }

    if (routine) {
      const created: MockLog = {
        id: `log-${Date.now()}`,
        routineId: routine.id,
        logDate,
        status,
        note: note ?? null,
        titleSnapshot: routine.title,
        categorySnapshot: routine.category,
        colorSnapshot: routine.color,
        iconSnapshot: routine.icon,
        startTimeSnapshot: routine.startTime,
        endTimeSnapshot: routine.endTime,
        completedAt: new Date().toISOString(),
      };
      state.logs.push(created);
      saveState(state);
      return { status, logDate, routineId, log: created } as T;
    }
  }

  // History Overview
  if (pathname === '/api/history/overview' && method === 'GET') {
    const year = Number(url.searchParams.get('year') || now.getFullYear());
    const month = Number(url.searchParams.get('month') || now.getMonth() + 1);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const active = state.routines.filter((r) => !r.isArchived);

    const monthsSummary = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const prefix = `${year}-${String(m).padStart(2, '0')}`;
      const mLogs = state.logs.filter((l) => l.logDate.startsWith(prefix));
      const completed = mLogs.filter((l) => l.status === 'COMPLETED');
      return {
        month: m,
        completedCount: completed.length,
        skippedCount: mLogs.filter((l) => l.status === 'SKIPPED').length,
        activeDays: new Set(completed.map((l) => l.logDate)).size,
      };
    });

    const daysSummary = Array.from({ length: daysInMonth }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      const dLogs = state.logs.filter((l) => l.logDate === dateStr);
      const completedCount = dLogs.filter((l) => l.status === 'COMPLETED').length;
      const skippedCount = dLogs.filter((l) => l.status === 'SKIPPED').length;
      const scheduled = active.filter((r) => r.daysOfWeek.includes(dow)).length;
      const eff = Math.max(scheduled - skippedCount, completedCount);
      return {
        date: dateStr,
        day,
        dayOfWeek: dow,
        completedCount,
        skippedCount,
        expectedCount: Math.max(scheduled, completedCount + skippedCount),
        completionRate: eff === 0 ? 0 : Math.min(100, Math.round((completedCount / eff) * 100)),
        isToday: dateStr === todayStr,
        isFuture: dateStr > todayStr,
      };
    });

    const res: HistoryOverviewResponse = {
      today: todayStr,
      selectedYear: year,
      selectedMonth: month,
      availableYears: [now.getFullYear() - 1, now.getFullYear()],
      monthsSummary,
      daysSummary,
      monthTotals: {
        totalCompleted: daysSummary.reduce((s, d) => s + d.completedCount, 0),
        activeDays: daysSummary.filter((d) => d.completedCount > 0).length,
      },
      stats: {
        currentStreak: 5,
        bestStreak: 9,
        consistency7d: 82,
        consistency30d: 78,
        totalCompletedAllTime: state.logs.filter((l) => l.status === 'COMPLETED').length,
      },
    };
    return res as T;
  }

  // History Day Detail
  if (pathname === '/api/history/day' && method === 'GET') {
    const dateStr = url.searchParams.get('date') || todayStr;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const dLogs = state.logs.filter((l) => l.logDate === dateStr);
    const loggedIds = new Set(dLogs.filter((l) => l.routineId).map((l) => l.routineId!));

    const loggedItems = dLogs.map((l) => ({
      key: l.id,
      logId: l.id,
      routineId: l.routineId,
      title: l.titleSnapshot,
      category: l.categorySnapshot,
      color: l.colorSnapshot,
      icon: l.iconSnapshot,
      startTime: l.startTimeSnapshot,
      endTime: l.endTimeSnapshot,
      status: l.status as 'COMPLETED' | 'SKIPPED' | 'PENDING',
      note: l.note,
      completedAt: l.completedAt,
      isHistoricalSnapshotOnly: l.routineId === null,
      canToggle: l.routineId !== null,
    }));

    const unlogged = state.routines
      .filter((r) => !r.isArchived && r.daysOfWeek.includes(dow) && !loggedIds.has(r.id))
      .map((r) => ({
        key: `routine-${r.id}`,
        logId: null,
        routineId: r.id,
        title: r.title,
        category: r.category,
        color: r.color,
        icon: r.icon,
        startTime: r.startTime,
        endTime: r.endTime,
        status: 'PENDING' as const,
        note: null,
        completedAt: null,
        isHistoricalSnapshotOnly: false,
        canToggle: true,
      }));

    const items = [...loggedItems, ...unlogged].sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );
    const completedCount = items.filter((i) => i.status === 'COMPLETED').length;
    const skippedCount = items.filter((i) => i.status === 'SKIPPED').length;
    const eff = Math.max(0, items.length - skippedCount);

    const res: HistoryDayDetailResponse = {
      date: dateStr,
      dayOfWeek: dow,
      dayNameThai: THAI_DAY_FULL_BY_INDEX[dow],
      isToday: dateStr === todayStr,
      isFuture: dateStr > todayStr,
      summary: {
        totalCount: items.length,
        completedCount,
        skippedCount,
        pendingCount: items.length - completedCount - skippedCount,
        completionRate: items.length === 0 ? 0 : eff === 0 ? 100 : Math.round((completedCount / eff) * 100),
      },
      items,
    };
    return res as T;
  }

  // Profile (Sandboxed User Demo Mode — ALWAYS USER role, NEVER exposes Admin or real invite code)
  if (pathname === '/api/profile' && method === 'GET') {
    const safeName = state.displayName.replace(/\s*\(Admin\)$/i, '').trim() || 'ผู้ทดลองใช้งาน';

    const res: ProfileResponse = {
      user: {
        id: 'preview-member',
        email: 'demo@myroutine.app',
        displayName: safeName,
        avatarUrl: state.avatarUrl ?? null,
        fullName: 'ผู้ทดลองใช้งาน (Demo)',
        contactInfo: '-',
        role: 'USER',
        isActive: true,
        timezone: state.timezone,
        lineLinked: false,
        lineUserIdMasked: null,
        lineNotifyEnabled: state.lineNotifyEnabled,
        lineMorningDigestEnabled: state.lineMorningDigestEnabled,
        lineDigestTime: state.lineDigestTime,
        lineLinkCode: null,
        createdAt: new Date().toISOString(),
      },
      notifications: {
        webPushConfigured: true,
        pushDevicesCount: state.pushDevicesCount ?? 0,
        lineConfigured: false,
        lineBotAddFriendUrl: null,
        lineQuotaUsed: 12,
        lineQuotaLimit: 300,
      },
      invite: {
        enabled: true,
        code: null,
        shareUrl: null,
      },
    };
    return res as T;
  }

  if (pathname === '/api/profile' && method === 'PATCH') {
    if (body.displayName) {
      state.displayName = body.displayName;
      const me = (state.adminUsers || []).find((u) => u.id === 'preview-member');
      if (me) me.displayName = body.displayName;
    }
    if (body.avatarUrl !== undefined) {
      state.avatarUrl = body.avatarUrl;
      const me = (state.adminUsers || []).find((u) => u.id === 'preview-member');
      if (me) me.avatarUrl = body.avatarUrl;
    }
    if (body.timezone) state.timezone = body.timezone;
    if (typeof body.lineNotifyEnabled === 'boolean') state.lineNotifyEnabled = body.lineNotifyEnabled;
    if (typeof body.lineMorningDigestEnabled === 'boolean')
      state.lineMorningDigestEnabled = body.lineMorningDigestEnabled;
    if (body.lineDigestTime) state.lineDigestTime = body.lineDigestTime;
    saveState(state);
    return { message: 'บันทึกโปรไฟล์และการตั้งค่าเรียบร้อยแล้ว' } as T;
  }

  if (pathname === '/api/push/subscribe' && method === 'POST') {
    state.pushDevicesCount = Math.max(1, state.pushDevicesCount || 0);
    saveState(state);
    return {
      message: 'เปิดรับการแจ้งเตือนบนอุปกรณ์นี้เรียบร้อยแล้ว',
      totalDevices: state.pushDevicesCount,
    } as T;
  }

  if (pathname === '/api/push/subscribe' && method === 'DELETE') {
    state.pushDevicesCount = 0;
    saveState(state);
    return { message: 'ปิดรับการแจ้งเตือนบนอุปกรณ์นี้แล้ว' } as T;
  }

  if (pathname === '/api/push/test' && method === 'POST') {
    return { message: 'ส่งการแจ้งเตือนทดสอบไปยังเครื่องนี้เรียบร้อยแล้ว!' } as T;
  }

  if (pathname === '/api/profile/line-link-code' && method === 'POST') {
    return { code: 'MR-DEMO88', expiresAt: new Date(Date.now() + 900000).toISOString() } as T;
  }

  // Hourly 24h Day Slots (Locked to Timezone)
  if (pathname === '/api/hourly/day' && method === 'GET') {
    const timezone = url.searchParams.get('timezone') || state.timezone || 'Asia/Bangkok';
    const localNow = getTimezoneClockInfo(timezone, now);
    const targetDate = url.searchParams.get('date') || localNow.dateStr;
    const [y, m, d] = targetDate.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const list = state.hourlySlots || [];
    const dayRoutines = state.routines.filter((r) => !r.isArchived && r.daysOfWeek.includes(dow));

    const slots = Array.from({ length: 24 }, (_, hour) => {
      const saved = list.find(
        (s) => s.logDate === targetDate && s.timezone === timezone && s.hour === hour
      );
      const routineHints = dayRoutines
        .filter((r) => Number(r.startTime.split(':')[0]) === hour)
        .map((r) => ({
          id: r.id,
          title: r.title,
          startTime: r.startTime,
          endTime: r.endTime,
          color: r.color,
          category: r.category,
        }));
      return {
        hour,
        startLabel: `${String(hour).padStart(2, '0')}:00`,
        endLabel: `${String(hour + 1).padStart(2, '0')}:00`,
        id: saved?.id ?? null,
        activity: saved?.activity ?? '',
        isDone: saved?.isDone ?? false,
        tag: saved?.tag ?? null,
        color: saved?.color ?? '#6366f1',
        incomeAmount: saved?.incomeAmount ?? 0,
        expenseAmount: saved?.expenseAmount ?? 0,
        financeNote: saved?.financeNote ?? null,
        updatedAt: saved?.updatedAt ?? null,
        routineHints,
      };
    });

    const totalIncome = slots.reduce((s, item) => s + item.incomeAmount, 0);
    const totalExpense = slots.reduce((s, item) => s + item.expenseAmount, 0);

    const res: HourlyDayResponse = {
      date: targetDate,
      today: localNow.dateStr,
      timezone,
      currentHour: localNow.hour,
      dayOfWeek: dow,
      dayNameThai: THAI_DAY_FULL_BY_INDEX[dow],
      isToday: targetDate === localNow.dateStr,
      isFuture: targetDate > localNow.dateStr,
      summary: {
        totalSlots: 24,
        filledCount: slots.filter(
          (s) => s.activity.trim().length > 0 || s.incomeAmount > 0 || s.expenseAmount > 0
        ).length,
        doneCount: slots.filter((s) => s.isDone).length,
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
      },
      slots,
    };
    return res as T;
  }

  if (pathname === '/api/hourly/slot' && method === 'PUT') {
    const timezone = body.timezone || state.timezone || 'Asia/Bangkok';
    const {
      logDate,
      hour,
      activity = '',
      isDone = false,
      tag = null,
      color = '#6366f1',
      incomeAmount = 0,
      expenseAmount = 0,
      financeNote = null,
    } = body;
    if (!state.hourlySlots) state.hourlySlots = [];
    const idx = state.hourlySlots.findIndex(
      (s) => s.logDate === logDate && s.timezone === timezone && s.hour === hour
    );
    const trimmed = String(activity).trim();
    const incVal = Math.max(0, Number(incomeAmount) || 0);
    const expVal = Math.max(0, Number(expenseAmount) || 0);

    if (trimmed.length === 0 && !isDone && incVal === 0 && expVal === 0) {
      if (idx >= 0) state.hourlySlots.splice(idx, 1);
      saveState(state);
      return {
        cleared: true,
        slot: {
          hour,
          startLabel: `${String(hour).padStart(2, '0')}:00`,
          endLabel: `${String(hour + 1).padStart(2, '0')}:00`,
          id: null,
          activity: '',
          isDone: false,
          tag: null,
          color: '#6366f1',
          incomeAmount: 0,
          expenseAmount: 0,
          financeNote: null,
          updatedAt: null,
        },
      } as T;
    }

    const updated: MockHourlySlot = {
      id: idx >= 0 ? state.hourlySlots[idx].id : `hs-${Date.now()}-${hour}`,
      logDate,
      timezone,
      hour,
      activity: trimmed,
      isDone: Boolean(isDone),
      tag,
      color,
      incomeAmount: incVal,
      expenseAmount: expVal,
      financeNote: financeNote ? String(financeNote).trim() : null,
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) state.hourlySlots[idx] = updated;
    else state.hourlySlots.push(updated);
    saveState(state);

    return {
      cleared: false,
      slot: {
        ...updated,
        startLabel: `${String(hour).padStart(2, '0')}:00`,
        endLabel: `${String(hour + 1).padStart(2, '0')}:00`,
      },
    } as T;
  }

  // Finance Analytics Mock APIs (7-Day & 2-Year Views locked to Time Zone)
  if (pathname === '/api/finance/7days' && method === 'GET') {
    const timezone = url.searchParams.get('timezone') || state.timezone || 'Asia/Bangkok';
    const localNow = getTimezoneClockInfo(timezone, now);
    const startDate = shiftDateStr(localNow.dateStr, -6);
    const list = (state.hourlySlots || []).filter(
      (s) => s.timezone === timezone && (s.incomeAmount > 0 || s.expenseAmount > 0)
    );

    const days = Array.from({ length: 7 }, (_, idx) => {
      const dateStr = shiftDateStr(startDate, idx);
      const [y, m, d] = dateStr.split('-').map(Number);
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const daySlots = list
        .filter((s) => s.logDate === dateStr)
        .sort((a, b) => a.hour - b.hour);
      const income = daySlots.reduce((s, x) => s + x.incomeAmount, 0);
      const expense = daySlots.reduce((s, x) => s + x.expenseAmount, 0);
      return {
        date: dateStr,
        day: d,
        dayOfWeek: dow,
        dayNameThai: THAI_DAY_FULL_BY_INDEX[dow],
        isToday: dateStr === localNow.dateStr,
        income,
        expense,
        net: income - expense,
        entryCount: daySlots.length,
        entries: daySlots.map((s) => ({
          id: s.id,
          hour: s.hour,
          startLabel: `${String(s.hour).padStart(2, '0')}:00`,
          endLabel: `${String(s.hour + 1).padStart(2, '0')}:00`,
          activity: s.activity,
          financeNote: s.financeNote,
          incomeAmount: s.incomeAmount,
          expenseAmount: s.expenseAmount,
          tag: s.tag,
          color: s.color,
        })),
      };
    });

    const totalIncome = days.reduce((s, d) => s + d.income, 0);
    const totalExpense = days.reduce((s, d) => s + d.expense, 0);
    const res: Finance7DaysResponse = {
      today: localNow.dateStr,
      timezone,
      startDate,
      endDate: localNow.dateStr,
      totals: { income: totalIncome, expense: totalExpense, net: totalIncome - totalExpense },
      days,
    };
    return res as T;
  }

  if (pathname === '/api/finance/2years' && method === 'GET') {
    const timezone = url.searchParams.get('timezone') || state.timezone || 'Asia/Bangkok';
    const localNow = getTimezoneClockInfo(timezone, now);
    const currentYear = localNow.year;
    const prevYear = currentYear - 1;
    const selectedYear = Number(url.searchParams.get('year') || currentYear);
    const selectedMonth = Number(url.searchParams.get('month') || localNow.month);
    const list = (state.hourlySlots || []).filter(
      (s) => s.timezone === timezone && (s.incomeAmount > 0 || s.expenseAmount > 0)
    );

    const twoYearMonths = [];
    for (const yr of [prevYear, currentYear]) {
      for (let m = 1; m <= 12; m++) {
        const prefix = `${yr}-${String(m).padStart(2, '0')}`;
        const rows = list.filter((s) => s.logDate.startsWith(prefix));
        const income = rows.reduce((s, r) => s + r.incomeAmount, 0);
        const expense = rows.reduce((s, r) => s + r.expenseAmount, 0);
        twoYearMonths.push({
          year: yr,
          month: m,
          key: prefix,
          income,
          expense,
          net: income - expense,
          activeDays: new Set(rows.map((r) => r.logDate)).size,
        });
      }
    }

    const monthsSummary = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const prefix = `${selectedYear}-${String(m).padStart(2, '0')}`;
      const rows = list.filter((s) => s.logDate.startsWith(prefix));
      const income = rows.reduce((s, r) => s + r.incomeAmount, 0);
      const expense = rows.reduce((s, r) => s + r.expenseAmount, 0);
      return {
        month: m,
        income,
        expense,
        net: income - expense,
        activeDays: new Set(rows.map((r) => r.logDate)).size,
      };
    });

    const daysInMonth = new Date(Date.UTC(selectedYear, selectedMonth, 0)).getUTCDate();
    const daysSummary = Array.from({ length: daysInMonth }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(selectedYear, selectedMonth - 1, day)).getUTCDay();
      const rows = list.filter((s) => s.logDate === dateStr);
      const income = rows.reduce((s, r) => s + r.incomeAmount, 0);
      const expense = rows.reduce((s, r) => s + r.expenseAmount, 0);
      return {
        date: dateStr,
        day,
        dayOfWeek: dow,
        income,
        expense,
        net: income - expense,
        entryCount: rows.length,
        isToday: dateStr === localNow.dateStr,
        isFuture: dateStr > localNow.dateStr,
      };
    });

    const inc2 = twoYearMonths.reduce((s, m) => s + m.income, 0);
    const exp2 = twoYearMonths.reduce((s, m) => s + m.expense, 0);
    const incY = monthsSummary.reduce((s, m) => s + m.income, 0);
    const expY = monthsSummary.reduce((s, m) => s + m.expense, 0);

    const res: Finance2YearsResponse = {
      today: localNow.dateStr,
      timezone,
      selectedYear,
      selectedMonth,
      availableYears: [prevYear, currentYear],
      totals2Years: { income: inc2, expense: exp2, net: inc2 - exp2 },
      totalsSelectedYear: { income: incY, expense: expY, net: incY - expY },
      twoYearMonths,
      monthsSummary,
      daysSummary,
    };
    return res as T;
  }

  if (pathname === '/api/finance/day' && method === 'GET') {
    const timezone = url.searchParams.get('timezone') || state.timezone || 'Asia/Bangkok';
    const localNow = getTimezoneClockInfo(timezone, now);
    const dateStr = url.searchParams.get('date') || localNow.dateStr;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const rows = (state.hourlySlots || [])
      .filter((s) => s.timezone === timezone && s.logDate === dateStr && (s.incomeAmount > 0 || s.expenseAmount > 0))
      .sort((a, b) => a.hour - b.hour);
    const income = rows.reduce((s, r) => s + r.incomeAmount, 0);
    const expense = rows.reduce((s, r) => s + r.expenseAmount, 0);
    const res: FinanceDayDetailResponse = {
      date: dateStr,
      timezone,
      dayOfWeek: dow,
      dayNameThai: THAI_DAY_FULL_BY_INDEX[dow],
      isToday: dateStr === localNow.dateStr,
      totals: { income, expense, net: income - expense },
      entries: rows.map((s) => ({
        id: s.id,
        hour: s.hour,
        startLabel: `${String(s.hour).padStart(2, '0')}:00`,
        endLabel: `${String(s.hour + 1).padStart(2, '0')}:00`,
        activity: s.activity,
        isDone: s.isDone,
        financeNote: s.financeNote,
        incomeAmount: s.incomeAmount,
        expenseAmount: s.expenseAmount,
        tag: s.tag,
        color: s.color,
      })),
    };
    return res as T;
  }

  if (pathname === '/api/hourly/overview' && method === 'GET') {
    const timezone = url.searchParams.get('timezone') || state.timezone || 'Asia/Bangkok';
    const localNow = getTimezoneClockInfo(timezone, now);
    const year = Number(url.searchParams.get('year') || localNow.year);
    const month = Number(url.searchParams.get('month') || localNow.month);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const list = (state.hourlySlots || []).filter((s) => s.timezone === timezone);

    const monthsSummary = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const prefix = `${year}-${String(m).padStart(2, '0')}`;
      const rows = list.filter((s) => s.logDate.startsWith(prefix) && (s.activity.trim() || s.isDone));
      return {
        month: m,
        filledHours: rows.filter((s) => s.activity.trim()).length,
        doneHours: rows.filter((s) => s.isDone).length,
        activeDays: new Set(rows.map((s) => s.logDate)).size,
      };
    });

    const daysSummary = Array.from({ length: daysInMonth }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      const rows = list.filter((s) => s.logDate === dateStr);
      return {
        date: dateStr,
        day,
        dayOfWeek: dow,
        filledHours: rows.filter((s) => s.activity.trim()).length,
        doneHours: rows.filter((s) => s.isDone).length,
        isToday: dateStr === localNow.dateStr,
        isFuture: dateStr > localNow.dateStr,
      };
    });

    const recordedTimezones = Array.from(
      new Set([timezone, ...(state.hourlySlots || []).map((s) => s.timezone)])
    );

    const res: HourlyOverviewResponse = {
      today: localNow.dateStr,
      timezone,
      selectedYear: year,
      selectedMonth: month,
      availableYears: [localNow.year - 1, localNow.year],
      recordedTimezones,
      monthsSummary,
      daysSummary,
      stats: {
        activeDaysInMonth: daysSummary.filter((d) => d.filledHours > 0 || d.doneHours > 0).length,
        totalHoursInMonth: daysSummary.reduce((a, b) => a + b.filledHours, 0),
        totalDoneInMonth: daysSummary.reduce((a, b) => a + b.doneHours, 0),
        totalHoursAllTime: list.filter((s) => s.activity.trim()).length,
      },
    };
    return res as T;
  }

  // Community & Online Presence Mock APIs
  if (pathname === '/api/community/heartbeat' && method === 'POST') {
    const users = state.adminUsers || [];
    const onlineCount = users.filter((u) => u.isActive && u.isOnline).length;
    return { ok: true, onlineCount, serverTime: new Date().toISOString() } as T;
  }

  if (pathname === '/api/community/overview' && method === 'GET') {
    const users = state.adminUsers || [];
    const members = users.map((u) => ({
      id: u.id,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl ?? null,
      role: u.role,
      isActive: u.isActive,
      isOnline: u.isActive && u.isOnline,
      isMe: u.id === 'preview-member',
      lastSeenAt: u.lastSeenAt,
      createdAt: u.createdAt,
    }));
    const onlineUsers = members.filter((m) => m.isOnline);
    const tickets = state.tickets || [];
    const res: CommunityOverviewResponse = {
      stats: {
        totalUsers: members.length,
        activeUsers: members.filter((m) => m.isActive).length,
        onlineCount: onlineUsers.length,
        bannedCount: members.filter((m) => !m.isActive).length,
        resolvedTicketsCount: tickets.filter((t) => t.status === 'RESOLVED').length,
      },
      onlineUsers,
      members,
      adminActions: state.adminActions || [],
      myTickets: tickets.map((t) => ({
        id: t.id,
        category: t.category,
        subject: t.subject,
        message: t.message,
        status: t.status,
        adminReply: t.adminReply,
        repliedByName: t.repliedByName,
        repliedAt: t.repliedAt,
        createdAt: t.createdAt,
      })),
      supportMessages: state.supportMessages || [],
    };
    return res as T;
  }

  if (pathname === '/api/community/tickets' && method === 'POST') {
    if (!state.tickets) state.tickets = [];
    const created: AdminTicketItem = {
      id: `ticket-${Date.now()}`,
      category: body.category || 'แจ้งปัญหาทั่วไป',
      subject: body.subject,
      message: body.message,
      status: 'OPEN',
      adminReply: null,
      repliedByName: null,
      repliedAt: null,
      createdAt: new Date().toISOString(),
      sender: {
        id: 'preview-member',
        displayName: state.displayName,
        fullName: 'ผู้ทดลองใช้งาน (Demo)',
        email: 'demo@myroutine.app',
        contactInfo: '-',
        isActive: true,
        isOnline: true,
      },
    };
    state.tickets.unshift(created);
    saveState(state);
    return {
      message: 'ส่งเรื่องแจ้งปัญหาถึงแอดมินเรียบร้อยแล้ว แอดมินจะตรวจสอบและตอบกลับโดยเร็วครับ',
      ticket: created,
    } as T;
  }

  if (pathname === '/api/community/support' && method === 'POST') {
    if (!state.supportMessages) state.supportMessages = [];
    const created: SupportMessageItem = {
      id: `sup-${Date.now()}`,
      userId: 'preview-member',
      displayName: state.displayName,
      avatarUrl: state.avatarUrl ?? null,
      role: 'USER',
      message: String(body.message || '').trim(),
      imageUrl: body.imageUrl || null,
      isMine: true,
      createdAt: new Date().toISOString(),
    };
    state.supportMessages.unshift(created);
    saveState(state);
    return {
      message: 'ขอบคุณสำหรับกำลังใจและการสนับสนุนมากๆ ครับ!',
      supportMessage: created,
    } as T;
  }

  if (pathname.startsWith('/api/community/support/') && method === 'DELETE') {
    const id = pathname.split('/')[4];
    state.supportMessages = (state.supportMessages || []).filter((m) => m.id !== id);
    saveState(state);
    return { message: 'ลบข้อความเรียบร้อยแล้ว' } as T;
  }

  // Admin Console Mock APIs are PERMANENTLY blocked in User Demo Mode
  if (pathname.startsWith('/api/admin/')) {
    throw new Error('โหมดทดลองใช้งานรองรับเฉพาะฝั่งผู้ใช้ทั่วไปเท่านั้น (ไม่มีสิทธิ์ผู้ดูแลระบบ)');
  }

  if (pathname === '/api/admin/users' && method === 'GET') {
    const users = state.adminUsers || [];
    const tickets = state.tickets || [];
    const sevenDaysAgo = Date.now() - 7 * 86400000;
    const res: AdminUsersResponse = {
      stats: {
        total: users.length,
        active: users.filter((u) => u.isActive).length,
        online: users.filter((u) => u.isActive && u.isOnline).length,
        disabled: users.filter((u) => !u.isActive).length,
        recent7d: users.filter((u) => new Date(u.createdAt).getTime() >= sevenDaysAgo).length,
        openTickets: tickets.filter((t) => t.status !== 'RESOLVED').length,
      },
      users,
    };
    return res as T;
  }

  if (pathname.startsWith('/api/admin/users/') && pathname.endsWith('/status') && method === 'PATCH') {
    const id = pathname.split('/')[4];
    const users = state.adminUsers || [];
    const target = users.find((u) => u.id === id);
    if (target) {
      target.isActive = Boolean(body.isActive);
      if (!target.isActive) target.isOnline = false;
      target.disabledAt = target.isActive ? null : new Date().toISOString();
      target.disabledReason = target.isActive
        ? null
        : body.reason || 'ปิดบัญชีโดยผู้ดูแลระบบ (ไม่ได้รับอนุญาต)';
      if (!state.adminActions) state.adminActions = [];
      state.adminActions.unshift({
        id: `act-${Date.now()}`,
        adminName: state.displayName,
        actionType: target.isActive ? 'UNBAN_USER' : 'BAN_USER',
        targetDisplayName: target.displayName,
        summary: target.isActive
          ? `ปลดแบนและเปิดใช้งานบัญชี "${target.displayName}" อีกครั้ง`
          : `ระงับบัญชีผู้ใช้ "${target.displayName}"`,
        detail: target.disabledReason,
        createdAt: new Date().toISOString(),
      });
      saveState(state);
      return {
        message: target.isActive
          ? `เปิดใช้งานบัญชี "${target.displayName}" อีกครั้งแล้ว`
          : `ปิดบัญชีผู้ใช้ "${target.displayName}" เรียบร้อยแล้ว`,
        user: target,
      } as T;
    }
  }

  if (pathname === '/api/admin/tickets' && method === 'GET') {
    const tickets = state.tickets || [];
    const res: AdminTicketsResponse = {
      stats: {
        total: tickets.length,
        open: tickets.filter((t) => t.status === 'OPEN').length,
        inProgress: tickets.filter((t) => t.status === 'IN_PROGRESS').length,
        resolved: tickets.filter((t) => t.status === 'RESOLVED').length,
      },
      tickets,
    };
    return res as T;
  }

  if (pathname.startsWith('/api/admin/tickets/') && pathname.endsWith('/reply') && method === 'PATCH') {
    const id = pathname.split('/')[4];
    const tickets = state.tickets || [];
    const target = tickets.find((t) => t.id === id);
    if (target) {
      target.adminReply = body.adminReply;
      target.status = body.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'RESOLVED';
      target.repliedByName = state.displayName;
      target.repliedAt = new Date().toISOString();
      if (!state.adminActions) state.adminActions = [];
      state.adminActions.unshift({
        id: `act-${Date.now()}`,
        adminName: state.displayName,
        actionType: target.status === 'RESOLVED' ? 'RESOLVE_TICKET' : 'REPLY_TICKET',
        targetDisplayName: target.sender.displayName,
        summary:
          target.status === 'RESOLVED'
            ? `แก้ไขปัญหา "${target.subject}" ของ ${target.sender.displayName} เรียบร้อยแล้ว`
            : `ตอบกลับคำร้อง "${target.subject}" ของ ${target.sender.displayName} (กำลังดำเนินการ)`,
        detail: body.adminReply,
        createdAt: new Date().toISOString(),
      });
      saveState(state);
      return {
        message:
          target.status === 'RESOLVED'
            ? 'ส่งคำตอบและปิดเคสว่าแก้ไขเรียบร้อยแล้ว'
            : 'ส่งคำตอบและอัปเดตสถานะเป็นกำลังดำเนินการแล้ว',
        ticket: target,
      } as T;
    }
  }

  return { ok: true, message: 'โหมดทดลองใช้งาน' } as T;
}
