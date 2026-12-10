export type UserRole = 'USER' | 'ADMIN';
export type LogStatus = 'COMPLETED' | 'SKIPPED';
export type DayItemStatus = 'COMPLETED' | 'SKIPPED' | 'PENDING';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type AdminActionType =
  | 'BAN_USER'
  | 'UNBAN_USER'
  | 'REPLY_TICKET'
  | 'RESOLVE_TICKET'
  | 'SECURITY_BLOCK'
  | 'APPROVE_ACCESS';

export type AccessAttemptStatus = 'BLOCKED' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type LineAccessStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Routine {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  cueText: string | null;
  category: string;
  color: string;
  icon: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
  notifyEnabled: boolean;
  defaultNotifyTime: string | null;
  notifyBeforeMinutes: number;
  followUpEnabled: boolean;
  followUpAfterMinutes: number;
  lineNotifyEnabled: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoutineDayOverride {
  id: string;
  overrideTitle: string | null;
  overrideStartTime: string | null;
  overrideEndTime: string | null;
  overrideNotifyTime: string | null;
  overrideNotifyEnabled: boolean | null;
  overrideLineNotifyEnabled: boolean | null;
  isCancelled: boolean;
}

export interface TodayRoutineItem extends Routine {
  standardNotifyTime: string;
  effectiveTitle: string;
  effectiveStartTime: string;
  effectiveEndTime: string;
  effectiveNotifyTime: string;
  effectiveNotifyEnabled: boolean;
  effectiveLineNotifyEnabled: boolean;
  isOverriddenToday: boolean;
  isCancelled: boolean;
  override: RoutineDayOverride | null;
  durationMinutes: number;
  log: {
    id: string;
    status: LogStatus;
    note: string | null;
    completedAt: string;
  } | null;
}

export interface UserStats {
  currentStreak: number;
  bestStreak: number;
  consistency7d: number;
  consistency30d: number;
  totalCompletedAllTime: number;
}

export interface TodayResponse {
  date: string;
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  dayNameThai: string;
  timezone: string;
  currentMinutes: number;
  summary: {
    totalCount: number;
    completedCount: number;
    skippedCount: number;
    pendingCount: number;
    progressPct: number;
  };
  stats: UserStats;
  items: TodayRoutineItem[];
}

export interface WeeklyDayGroup {
  dayOfWeek: number;
  dayNameThai: string;
  isToday: boolean;
  count: number;
  totalMinutes: number;
  items: Array<Routine & { durationMinutes: number }>;
}

export interface WeeklyResponse {
  todayDayOfWeek: number;
  days: WeeklyDayGroup[];
}

export interface HistoryMonthSummary {
  month: number;
  completedCount: number;
  skippedCount: number;
  activeDays: number;
}

export interface HistoryDaySummary {
  date: string;
  day: number;
  dayOfWeek: number;
  completedCount: number;
  skippedCount: number;
  expectedCount: number;
  completionRate: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface HistoryOverviewResponse {
  today: string;
  selectedYear: number;
  selectedMonth: number;
  availableYears: number[];
  monthsSummary: HistoryMonthSummary[];
  daysSummary: HistoryDaySummary[];
  monthTotals: {
    totalCompleted: number;
    activeDays: number;
  };
  stats: UserStats;
}

export interface HistoryDayDetailItem {
  key: string;
  logId: string | null;
  routineId: string | null;
  title: string;
  category: string;
  color: string;
  icon: string;
  startTime: string;
  endTime: string;
  status: DayItemStatus;
  note: string | null;
  completedAt: string | null;
  isHistoricalSnapshotOnly: boolean;
  canToggle: boolean;
}

export interface HistoryDayDetailResponse {
  date: string;
  dayOfWeek: number;
  dayNameThai: string;
  isToday: boolean;
  isFuture: boolean;
  summary: {
    totalCount: number;
    completedCount: number;
    skippedCount: number;
    pendingCount: number;
    completionRate: number;
  };
  items: HistoryDayDetailItem[];
}

export interface ProfileResponse {
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    fullName: string | null;
    contactInfo: string | null;
    role: UserRole;
    isActive: boolean;
    timezone: string;
    lineLinked: boolean;
    lineUserIdMasked: string | null;
    canUseLine?: boolean;
    lineAccessStatus?: LineAccessStatus;
    lineAccessReason?: string | null;
    lineAccessRequestedAt?: string | null;
    lineNotifyEnabled: boolean;
    lineMorningDigestEnabled: boolean;
    lineDigestTime: string;
    lineLinkCode: string | null;
    createdAt: string;
  };
  notifications: {
    webPushConfigured: boolean;
    pushDevicesCount: number;
    lineConfigured: boolean;
    lineBotAddFriendUrl: string | null;
    lineQuotaUsed: number;
    lineQuotaLimit: number;
  };
  invite: {
    enabled: boolean;
    code: string | null;
    shareUrl: string | null;
  };
}

export interface OverlapWarning {
  routineId: string;
  title: string;
  startTime: string;
  endTime: string;
  sharedDays: number[];
}

export interface HourlyRoutineHint {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  color: string;
  category: string;
}

export interface HourlySlotItem {
  hour: number; // 0..23
  startLabel: string; // "00:00"
  endLabel: string; // "01:00" .. "24:00"
  id: string | null;
  activity: string;
  isDone: boolean;
  tag: string | null;
  color: string;
  incomeAmount: number;
  expenseAmount: number;
  financeNote: string | null;
  updatedAt: string | null;
  routineHints?: HourlyRoutineHint[];
}

export interface HourlyDayResponse {
  date: string;
  today: string;
  timezone: string;
  currentHour: number;
  dayOfWeek: number;
  dayNameThai: string;
  isToday: boolean;
  isFuture: boolean;
  summary: {
    totalSlots: number;
    filledCount: number;
    doneCount: number;
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
  };
  slots: HourlySlotItem[];
}

export interface FinanceEntryItem {
  id: string;
  hour: number;
  startLabel: string;
  endLabel: string;
  activity: string;
  isDone?: boolean;
  financeNote: string | null;
  incomeAmount: number;
  expenseAmount: number;
  tag: string | null;
  color: string;
}

export interface Finance7DayItem {
  date: string;
  day: number;
  dayOfWeek: number;
  dayNameThai: string;
  isToday: boolean;
  income: number;
  expense: number;
  net: number;
  entryCount: number;
  entries: FinanceEntryItem[];
}

export interface Finance7DaysResponse {
  today: string;
  timezone: string;
  startDate: string;
  endDate: string;
  totals: {
    income: number;
    expense: number;
    net: number;
  };
  days: Finance7DayItem[];
}

export interface FinanceMonthPoint {
  year?: number;
  month: number;
  key?: string;
  income: number;
  expense: number;
  net: number;
  activeDays: number;
}

export interface FinanceDaySummary {
  date: string;
  day: number;
  dayOfWeek: number;
  income: number;
  expense: number;
  net: number;
  entryCount: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface Finance2YearsResponse {
  today: string;
  timezone: string;
  selectedYear: number;
  selectedMonth: number;
  availableYears: number[];
  totals2Years: {
    income: number;
    expense: number;
    net: number;
  };
  totalsSelectedYear: {
    income: number;
    expense: number;
    net: number;
  };
  twoYearMonths: Array<{
    year: number;
    month: number;
    key: string;
    income: number;
    expense: number;
    net: number;
    activeDays: number;
  }>;
  monthsSummary: FinanceMonthPoint[];
  daysSummary: FinanceDaySummary[];
}

export interface FinanceDayDetailResponse {
  date: string;
  timezone: string;
  dayOfWeek: number;
  dayNameThai: string;
  isToday: boolean;
  totals: {
    income: number;
    expense: number;
    net: number;
  };
  entries: FinanceEntryItem[];
}

export interface HourlyMonthSummary {
  month: number;
  filledHours: number;
  doneHours: number;
  activeDays: number;
}

export interface HourlyDaySummary {
  date: string;
  day: number;
  dayOfWeek: number;
  filledHours: number;
  doneHours: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface HourlyOverviewResponse {
  today: string;
  timezone: string;
  selectedYear: number;
  selectedMonth: number;
  availableYears: number[];
  recordedTimezones: string[];
  monthsSummary: HourlyMonthSummary[];
  daysSummary: HourlyDaySummary[];
  stats: {
    activeDaysInMonth: number;
    totalHoursInMonth: number;
    totalDoneInMonth: number;
    totalHoursAllTime: number;
  };
}

export interface AdminUserRecord {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  fullName: string | null;
  contactInfo: string | null;
  registerReason: string | null;
  role: UserRole;
  isActive: boolean;
  isOnline: boolean;
  lastSeenAt: string;
  disabledAt: string | null;
  disabledReason: string | null;
  signupIp: string | null;
  signupUserAgent: string | null;
  timezone: string;
  lineLinked: boolean;
  lineAccessStatus?: LineAccessStatus;
  lineAccessReason?: string | null;
  lineAccessRequestedAt?: string | null;
  createdAt: string;
  counts: {
    routines: number;
    hourlySlots: number;
    dailyLogs: number;
  };
}

export interface AdminUsersResponse {
  stats: {
    total: number;
    active: number;
    online: number;
    disabled: number;
    recent7d: number;
    openTickets: number;
    pendingLineRequests?: number;
  };
  users: AdminUserRecord[];
}

export interface CommunityMember {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  isActive: boolean;
  isOnline: boolean;
  isMe: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface AdminActionLogItem {
  id: string;
  adminName: string;
  actionType: AdminActionType;
  targetDisplayName: string | null;
  summary: string;
  detail: string | null;
  createdAt: string;
}

export interface SupportTicketItem {
  id: string;
  category: string;
  subject: string;
  message: string;
  status: TicketStatus;
  adminReply: string | null;
  repliedByName: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface SupportMessageItem {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  message: string;
  imageUrl: string | null;
  isMine: boolean;
  createdAt: string;
}

export interface CommunityOverviewResponse {
  stats: {
    totalUsers: number;
    activeUsers: number;
    onlineCount: number;
    bannedCount: number;
    resolvedTicketsCount: number;
  };
  onlineUsers: CommunityMember[];
  members: CommunityMember[];
  adminActions: AdminActionLogItem[];
  myTickets: SupportTicketItem[];
  supportMessages: SupportMessageItem[];
}

export interface AdminTicketItem extends SupportTicketItem {
  sender: {
    id: string;
    displayName: string;
    fullName: string | null;
    email: string;
    contactInfo: string | null;
    isActive: boolean;
    isOnline: boolean;
  };
}

export interface AdminTicketsResponse {
  stats: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
  };
  tickets: AdminTicketItem[];
}

export interface AdminAccessAttemptItem {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  providedCode: string | null;
  hitCount: number;
  status: AccessAttemptStatus;
  requesterName: string | null;
  requesterEmail: string | null;
  contactInfo: string | null;
  requestNote: string | null;
  unlockToken: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  usedAt: string | null;
  lastSeenAt: string;
  createdAt: string;
}

export interface AdminAccessAttemptsResponse {
  stats: {
    totalPeople: number;
    totalHits: number;
    blocked: number;
    pending: number;
    approved: number;
    rejected: number;
    unusedLinks?: number;
    usedLinks?: number;
  };
  attempts: AdminAccessAttemptItem[];
}
