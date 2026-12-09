# My Routine — ระบบบันทึกและแจ้งเตือนตารางเรียน & กิจวัตรประจำวัน

เว็บแอปพลิเคชันแบบ **PWA (Progressive Web App)** สำหรับจัดการตารางเรียนและกิจวัตรประจำวันแบบเรียลไทม์ ออกแบบมาเพื่อ **ใช้งานส่วนตัวและแชร์เฉพาะเพื่อนที่มีลิงก์เชิญ** ช่วยคนขี้ลืมไม่ให้พลาดกิจกรรมสำคัญ และย้อนดูประวัติได้ง่ายด้วย **ฟิลเตอร์ ปี / เดือน / วัน แบบปุ่มใหญ่กดง่าย**

---

## ฟีเจอร์หลัก (Core Features)
1. **วันนี้ (Today's Checklist):**
   - เวลาและวันที่ไทยแบบเรียลไทม์ + วงแหวนและแถบความคืบหน้า
   - การ์ด **Now / Up Next / Overdue Spotlight** โชว์ทันทีว่าตอนนี้ต้องทำอะไร พร้อม **Mini Focus Timer**
   - ติ๊กเช็กแบบ **Optimistic UI** (กดแล้วติดทันที + ปุ่มเลิกทำ) + สถานะ **ข้ามวันนี้** + จดโน้ตสั้นๆ
2. **ประวัติย้อนหลัง (History & Insights — ปุ่มใหญ่ทั้งหมด ไม่มีปฏิทินเล็กจิ๋ว):**
   - ปุ่มลัด `วันนี้ / เมื่อวาน / 3 วันก่อน / 7 วันก่อน`
   - ปุ่มเลือก **ปี**, กริดเลือก **เดือน (12 ปุ่มใหญ่)** และกริดเลือก **วันที่ (ตัวเลขใหญ่ + สี Heatmap ตามอัตราสำเร็จ)**
   - ดูรายการย้อนหลังของวันที่เลือก (เก็บ Snapshot ไว้ครบแม้แก้หรือลบกิจกรรมไปแล้ว) + ติ๊กเก็บตกและจดโน้ตย้อนหลังได้
3. **รายสัปดาห์ (Weekly Preview):**
   - แท็บเลือกวันขนาดใหญ่ จ.–อา. พร้อมกราฟแท่งแสดงความหนาแน่นและเวลารวมแต่ละวัน
4. **จัดการตาราง & การแจ้งเตือน (Manage & Hybrid Notifications):**
   - ฟอร์มเพิ่ม/แก้ไข/พักชั่วคราว/ลบ กิจกรรม + ตรวจเวลาทับซ้อน + ช่อง **If-Then Cue** (ตัวกระตุ้นเตือนความจำ)
   - **Web Push Notification (PWA):** ฟรีไม่อั้น + เตือนล่วงหน้า + **เตือนซ้ำอัตโนมัติถ้าเลยเวลาแล้วยังไม่ติ๊ก (Follow-up Nudge)** + ปุ่มทดสอบส่ง Push + คำแนะนำติดตั้งบน iOS Safari
   - **LINE Messaging API (Optional):** แจ้งเตือนด้วย Flex Message การ์ดสวยๆ + นับโควตาฟรี `X/300` ต่อเดือน + โหมดสรุปตารางเช้าวันละ 1 รอบ + **พิมพ์ "วันนี้" หรือกดติ๊กในแชท LINE ฟรีไม่อั้น (Reply API)**
5. **Private Invite-Only:**
   - ใส่ `robots.txt` (`Disallow: /`) + `noindex` ไม่ให้ Google เก็บเว็บ
   - สมัครสมาชิกได้เฉพาะผู้ที่มี **Invite Link (`/register?invite=YOUR_CODE`)**

---

## โครงสร้างโปรเจกต์ (Monorepo)

```text
MyRoutine/
├── backend/       # Node.js + Express + TypeScript + Prisma + Web Push + LINE API
├── frontend/      # Next.js (App Router) + TypeScript + Tailwind CSS + PWA
├── render.yaml    # 1-Click Render Blueprint สำหรับ Deploy Backend
└── README.md
```

---

## วิธีรันทดสอบบนเครื่อง (Local Setup)

### 1. เตรียม Supabase (ฟรี)
1. สมัครและสร้างโปรเจกต์ที่ [supabase.com](https://supabase.com)
2. ไปที่ **Project Settings → API** คัดลอก:
   - `Project URL` → `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` *(ใช้เฉพาะใน Backend เท่านั้น)*
3. ไปที่ **Project Settings → Database → Connection string (URI)** คัดลอก 2 ค่า:
   - **Transaction Pooler (port 6543)** เพิ่ม `?pgbouncer=true&connection_limit=1` → ใส่ใน `DATABASE_URL`
   - **Direct / Session Pooler (port 5432)** → ใส่ใน `DIRECT_URL`

### 2. สร้าง VAPID Keys สำหรับ Web Push
```bash
cd backend
npm run vapid:generate
```
นำ `publicKey` และ `privateKey` ที่ได้ไปใส่ใน `.env` ของทั้ง `backend` และ `frontend`

### 3. ตั้งค่า `.env` และสร้างตารางฐานข้อมูล
- คัดลอก `backend/.env.example` → `backend/.env` แล้วกรอกค่าให้ครบ
- คัดลอก `frontend/.env.example` → `frontend/.env.local` แล้วกรอกค่าให้ครบ

จากนั้นรันคำสั่งสร้างตารางใน Supabase:
```bash
cd backend
npm install
npx prisma db push
npm run dev
```
เปิดอีก Terminal สำหรับ Frontend:
```bash
cd frontend
npm install
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:3000/register?invite=myroutine-friends-2026` (ตามค่า `INVITE_CODE` ที่คุณตั้งไว้ใน `backend/.env`)

---

## การตั้งค่าแจ้งเตือนผ่าน LINE (Optional — ฟรี 300 Push/เดือน + Reply ไม่อั้น)
1. ไปที่ [LINE Developers Console](https://developers.line.biz/) → สร้าง **Provider** และ **Messaging API Channel** (ฟรี)
2. คัดลอก **Channel Secret** และกด Issue **Channel Access Token (long-lived)** นำไปใส่ใน `backend/.env` (`LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`)
3. หลัง Deploy Backend แล้ว นำ URL `https://your-backend.onrender.com/api/line/webhook` ไปใส่ในช่อง **Webhook URL** ของ LINE Developers และเปิด **Use webhook**
4. เปิดแอป My Routine → หน้า **จัดการ** → แท็บ **แจ้งเตือน & ตั้งค่า** → กด **"สร้างรหัสเชื่อม LINE"** แล้วส่งรหัส `MR-XXXXXX` เข้าไปในแชท LINE Bot เพื่อเชื่อมต่อบัญชีอัตโนมัติ

---

## ขั้นตอน Deploy ขึ้นโฮสต์ฟรี 100%

1. **Push โค้ดขึ้น GitHub** (ตั้งเป็น Private Repository ได้)
2. **Deploy Backend บน Render Free Tier:**
   - สร้าง Web Service จาก GitHub repo เลือก Root Directory = `backend`
   - Build Command: `npm install && npm run build`
   - Start Command: `npx prisma db push --skip-generate && npm start`
   - Health Check Path: `/api/health`
   - ใส่ Environment Variables ทั้งหมดตาม `backend/.env.example`
3. **Deploy Frontend บน Vercel Free Tier:**
   - Import GitHub repo เลือก Root Directory = `frontend`
   - ใส่ Environment Variables (`NEXT_PUBLIC_API_URL` = URL ของ Render, Supabase keys, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`)
   - นำโดเมน Vercel ที่ได้ไปอัปเดตใน `FRONTEND_URL` บน Render
4. **ตั้ง External Cron (cron-job.org) ทุก 5 นาที:**
   - URL: `https://your-backend.onrender.com/api/cron/check-reminders`
   - Method: `POST`
   - Schedule: ทุกๆ 5 นาที (`*/5 * * * *`)
   - Custom Header: `x-cron-secret: <ค่า CRON_SECRET ที่ตั้งบน Render>`
   - *ข้อดี:* นอกจากเช็กส่งแจ้งเตือนตรงเวลาทุก 5 นาทีแล้ว ยังช่วยปลุก Render Free Tier ไม่ให้หลับอีกด้วย

---

## แนวทางอัปเกรดในอนาคต (Free → Paid Tier)
โค้ดชุดนี้ถูกออกแบบแบบ Clean Architecture ไม่มี Hack ที่ผูกติดกับ Free Tier:
- เมื่อต้องการความเร็วสูงสุด (Zero Cold Start) สามารถอัปเกรด Render จาก Free → Starter หรือย้าย Docker/Node ไป Railway / Fly.io / VPS และอัปเกรด Supabase Pro ได้ทันทีโดย **ไม่ต้องแก้โค้ด** เปลี่ยนแค่ Environment Variables ครับ
