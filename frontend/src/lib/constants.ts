export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

export const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
] as const;

export const THAI_DAYS = [
  { value: 1, short: 'จ.', full: 'จันทร์' },
  { value: 2, short: 'อ.', full: 'อังคาร' },
  { value: 3, short: 'พ.', full: 'พุธ' },
  { value: 4, short: 'พฤ.', full: 'พฤหัสบดี' },
  { value: 5, short: 'ศ.', full: 'ศุกร์' },
  { value: 6, short: 'ส.', full: 'เสาร์' },
  { value: 0, short: 'อา.', full: 'อาทิตย์' },
] as const;

export const THAI_DAY_SHORT_BY_INDEX = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'] as const;
export const THAI_DAY_FULL_BY_INDEX = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
] as const;

export const CATEGORIES = [
  'เรียน',
  'ภาษา',
  'ออกกำลังกาย',
  'สุขภาพ',
  'งาน/โปรเจกต์',
  'ส่วนตัว',
  'ทั่วไป',
] as const;

export const COLOR_SWATCHES = [
  { name: 'Indigo', value: '#6366f1' },
  { name: 'Violet', value: '#8b5cf6' },
  { name: 'Sky', value: '#0ea5e9' },
  { name: 'Cyan', value: '#06b6d4' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Rose', value: '#f43f5e' },
  { name: 'Pink', value: '#ec4899' },
] as const;

export const ICON_OPTIONS = [
  { key: 'sparkles', label: 'ทั่วไป' },
  { key: 'book-open', label: 'เรียน' },
  { key: 'languages', label: 'ภาษา' },
  { key: 'dumbbell', label: 'ออกกำลังกาย' },
  { key: 'droplets', label: 'ดื่มน้ำ' },
  { key: 'moon', label: 'นอน' },
  { key: 'code', label: 'เขียนโค้ด' },
  { key: 'brain', label: 'ทบทวน' },
  { key: 'coffee', label: 'พักผ่อน' },
  { key: 'heart', label: 'สุขภาพ' },
  { key: 'music', label: 'ดนตรี' },
  { key: 'sun', label: 'ยามเช้า' },
] as const;

export const NOTIFY_BEFORE_OPTIONS = [
  { value: 0, label: 'ตรงเวลา' },
  { value: 5, label: 'ก่อน 5 นาที' },
  { value: 10, label: 'ก่อน 10 นาที' },
  { value: 15, label: 'ก่อน 15 นาที' },
  { value: 30, label: 'ก่อน 30 นาที' },
] as const;

export const TIMEZONE_OPTIONS = [
  { value: 'Asia/Bangkok', short: 'ไทย (UTC+7)', label: 'ไทย — Bangkok (UTC+7)' },
  { value: 'Asia/Singapore', short: 'สิงคโปร์ (UTC+8)', label: 'สิงคโปร์ — Singapore (UTC+8)' },
  { value: 'Asia/Tokyo', short: 'ญี่ปุ่น (UTC+9)', label: 'ญี่ปุ่น — Tokyo (UTC+9)' },
  { value: 'Asia/Seoul', short: 'เกาหลี (UTC+9)', label: 'เกาหลีใต้ — Seoul (UTC+9)' },
  { value: 'Australia/Sydney', short: 'ซิดนีย์ (AEST)', label: 'ออสเตรเลีย — Sydney' },
  { value: 'Europe/London', short: 'ลอนดอน (UK)', label: 'อังกฤษ — London (GMT/BST)' },
  { value: 'Europe/Paris', short: 'ปารีส (EU)', label: 'ยุโรป — Paris (CET)' },
  { value: 'America/New_York', short: 'นิวยอร์ก (US-E)', label: 'สหรัฐฯ — New York (EST/EDT)' },
  { value: 'America/Los_Angeles', short: 'แอลเอ (US-W)', label: 'สหรัฐฯ — Los Angeles (PST/PDT)' },
  { value: 'UTC', short: 'UTC (สากล)', label: 'เวลามาตรฐานสากล — UTC' },
] as const;

export const HOURLY_QUICK_TAGS = [
  { label: 'เรียนหนังสือ', color: '#6366f1' },
  { label: 'อ่านอังกฤษ', color: '#f59e0b' },
  { label: 'ทำงาน/โปรเจกต์', color: '#0ea5e9' },
  { label: 'ออกกำลังกาย', color: '#10b981' },
  { label: 'กินข้าว', color: '#f97316' },
  { label: 'พักผ่อน', color: '#ec4899' },
  { label: 'เดินทาง', color: '#14b8a6' },
  { label: 'นอนหลับ', color: '#8b5cf6' },
] as const;
