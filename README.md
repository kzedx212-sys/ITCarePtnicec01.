# IT Care Ptnicec

ระบบแจ้งปัญหาและซ่อมบำรุงคอมพิวเตอร์ภายใน **วิทยาลัยการอาชีพปัตตานี** (Full-Stack Web Application)

## โครงสร้างระบบ

- **Frontend**: React 19 + TypeScript + Tailwind CSS + Framer Motion + Recharts
- **Backend API**: Express (`server.ts`) พร้อมตรวจสอบสิทธิ์ทุก API route
- **Database**: PostgreSQL (เชื่อมต่อจริงผ่าน Cloud SQL ในสภาพแวดล้อมนี้ และรองรับการย้ายไปยัง **Supabase** ด้วยไฟล์ `supabase/schema.sql`)
- **Authentication**:
  - สมัครสมาชิก / เข้าสู่ระบบด้วย **Email & Password** (เข้ารหัสด้วย `scrypt` + Session Token ตรวจสอบฝั่งเซิร์ฟเวอร์)
  - เข้าสู่ระบบด้วย **Google Account (OAuth)**
  - หน้า **เข้าสู่ระบบผู้ดูแลระบบ (Admin Login)** แยกต่างหาก พร้อมระบบสิทธิ์ RBAC (`user` / `admin`)

## ตารางฐานข้อมูล

1. `profiles` — ข้อมูลผู้ใช้งานและสิทธิ์ (`role`: `user` หรือ `admin`)
2. `technicians` — ข้อมูลช่างผู้รับผิดชอบ
3. `tickets` — รายการแจ้งปัญหาคอมพิวเตอร์และอุปกรณ์ IT
4. `ticket_images` — รูปภาพประกอบการแจ้งซ่อม (ตรวจสอบประเภทและ magic bytes รองรับ JPG/PNG/WEBP สูงสุด 3 MB/ไฟล์ สูงสุด 5 รูป)
5. `repair_updates` — ประวัติการเปลี่ยนสถานะและบันทึกการซ่อม (Timeline)
6. `announcements` — ข่าวประชาสัมพันธ์จากผู้ดูแลระบบ
7. `auth_sessions` — เซสชันฝั่งเซิร์ฟเวอร์ (เก็บเฉพาะ SHA-256 hash)
8. `system_settings` — การตั้งค่าระบบและรหัสผ่านผู้ดูแลที่เข้ารหัสแล้ว

## การตั้งค่าและเริ่มต้นใช้งาน

1. คัดลอกไฟล์ `.env.example` เป็น `.env` และตั้งค่าตัวแปรที่จำเป็น
2. ติดตั้งแพ็กเกจด้วย `npm install`
3. อัปเดตโครงสร้างฐานข้อมูลด้วย `npm run db:push`
4. รันชุดทดสอบตรรกะหลักด้วย `npm test`
5. เริ่มเซิร์ฟเวอร์ด้วย `npm run dev`

## การตั้งค่าและโอนสิทธิ์ให้วิทยาลัย (Handover to Supabase / Admin ใหม่)

1. **โอนโปรเจกต์ Supabase ให้บัญชีกลางของวิทยาลัย**:
   - สร้างบัญชีและ Organization ของวิทยาลัยบน Supabase
   - ใช้ฟีเจอร์ **Transfer Project** หรือสร้างโปรเจกต์ใหม่แล้วรันไฟล์ [`supabase/schema.sql`](./supabase/schema.sql) ใน SQL Editor
   - ไฟล์ SQL จะสร้างครบทั้ง 6 ตาราง, Foreign Key, Triggers, **Row Level Security (RLS)** และ Bucket `ticket-images`
2. **เปลี่ยนผู้ดูแลระบบ (Admin)**:
   - ในหน้า Admin Dashboard -> แท็บ **ผู้ใช้งาน** ผู้ดูแลปัจจุบันสามารถเลื่อนสิทธิ์หรือถอดสิทธิ์บัญชีอื่นได้
   - หรือแก้ไขโดยตรงในฐานข้อมูล:
     ```sql
     UPDATE profiles SET role = 'admin' WHERE email = 'admin@ptnicec.ac.th';
     ```
3. **การส่งออกและสำรองข้อมูล (Export / Import)**:
   - หน้า Admin Dashboard มีปุ่ม **ส่งออก CSV** (รองรับภาษาไทยใน Microsoft Excel ด้วย UTF-8 BOM)
   - สามารถสำรองฐานข้อมูล PostgreSQL ทั้งชุดได้ด้วย `pg_dump` และนำเข้าด้วย `psql`
4. **ความปลอดภัย**:
   - ห้ามใส่ `SUPABASE_SERVICE_ROLE_KEY` หรือ `SQL_PASSWORD` ลงในไฟล์ Frontend หรือใช้ prefix `VITE_`
   - ผู้สมัครสมาชิกทั่วไปจะได้รับสิทธิ์ `user` เสมอ ไม่สามารถกำหนดสิทธิ์ตัวเองเป็น `admin` ได้
