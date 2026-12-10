import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      details: err.details,
    });
  }

  // Handle oversized payloads & malformed JSON cleanly without 500 leaks
  const maybeHttpErr = err as { type?: string; status?: number };
  if (maybeHttpErr?.type === 'entity.too.large' || maybeHttpErr?.status === 413) {
    return res.status(413).json({ error: 'ขนาดข้อมูลที่ส่งมามีขนาดใหญ่เกินกำหนด' });
  }
  if (maybeHttpErr?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'ข้อมูลที่ส่งมาไม่ถูกต้อง',
      details: err.flatten().fieldErrors,
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'ข้อมูลนี้มีอยู่ในระบบแล้ว' });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'ไม่พบข้อมูลที่ต้องการ' });
    }
    if (err.code === 'P2023') {
      return res.status(400).json({ error: 'รูปแบบรหัสอ้างอิงไม่ถูกต้อง' });
    }
  }

  console.error('Unhandled server error:', err);
  return res.status(500).json({
    error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง',
  });
}
