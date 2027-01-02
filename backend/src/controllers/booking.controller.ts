import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import {
  SUPPORTED_CITY,
  APPOINTMENT_SLOTS,
  MAX_DAILY_APPOINTMENTS,
  formatDateTR,
  getTodayIstanbulDateStr,
  isWeekendDate,
} from '../utils/istanbul';
import { ensureBookingDefaults } from '../utils/seedBookingData';

let defaultsChecked = false;
const ensureOnce = async () => {
  if (defaultsChecked) return;
  await ensureBookingDefaults();
  defaultsChecked = true;
};

/* ---------------- PUBLIC / CLIENT ENDPOINTS ---------------- */

export const getPublicDistricts = async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureOnce();
    const allActiveCitiesRows = await prisma.districtPricing.findMany({
      where: { isActive: true },
      select: { city: true },
      distinct: ['city'],
      orderBy: { city: 'asc' },
    });
    const cities = allActiveCitiesRows.length > 0
      ? allActiveCitiesRows.map((r) => r.city)
      : [SUPPORTED_CITY];

    const requestedCity = typeof req.query.city === 'string' && req.query.city.trim()
      ? req.query.city.trim()
      : cities[0];

    const districts = await prisma.districtPricing.findMany({
      where: { city: requestedCity, isActive: true },
      include: {
        inspector: { select: { id: true, name: true, phone: true } },
        partnerBranch: { select: { id: true, title: true, city: true, district: true, address: true, phone: true } },
      },
      orderBy: { district: 'asc' },
    });

    res.status(200).json({
      city: requestedCity,
      cities,
      districts,
    });
  } catch (error) {
    console.error('getPublicDistricts error', error);
    res.status(500).json({ error: 'İlçe fiyatları alınamadı.' });
  }
};

export const getPublicAvailability = async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureOnce();
    const rawDays = Number(req.query.days);
    const daysAhead = Number.isFinite(rawDays) && rawDays >= 7 && rawDays <= 90 ? Math.floor(rawDays) : 35;

    const todayStr = getTodayIstanbulDateStr();
    const [ty, tm, td] = todayStr.split('-').map(Number);
    const startUTC = new Date(Date.UTC(ty, tm - 1, td));

    const weekendDates: Array<{ date: string; dayName: string }> = [];
    for (let i = 0; i <= daysAhead; i++) {
      const cur = new Date(startUTC.getTime() + i * 24 * 60 * 60 * 1000);
      const day = cur.getUTCDay();
      if (day === 6 || day === 0) {
        weekendDates.push({
          date: formatDateTR(cur),
          dayName: day === 6 ? 'Cumartesi' : 'Pazar',
        });
      }
    }

    const dateList = weekendDates.map((d) => d.date);

    const [closedRows, bookedRows] = await Promise.all([
      prisma.closedDate.findMany({ where: { date: { in: dateList } } }),
      prisma.expertiseRequest.findMany({
        where: {
          appointmentDate: { in: dateList },
          status: { not: 'CANCELLED' },
        },
        select: { appointmentDate: true, appointmentSlot: true },
      }),
    ]);

    const closedMap = new Map(closedRows.map((c) => [c.date, c.reason || 'Acil durum / kapalı']));
    const bookedByDate = new Map<string, Set<string>>();
    const countByDate = new Map<string, number>();

    for (const row of bookedRows) {
      if (!row.appointmentDate) continue;
      countByDate.set(row.appointmentDate, (countByDate.get(row.appointmentDate) || 0) + 1);
      if (row.appointmentSlot) {
        if (!bookedByDate.has(row.appointmentDate)) {
          bookedByDate.set(row.appointmentDate, new Set());
        }
        bookedByDate.get(row.appointmentDate)!.add(row.appointmentSlot);
      }
    }

    const days = weekendDates.map(({ date, dayName }) => {
      const isClosed = closedMap.has(date);
      const bookedSlots = bookedByDate.get(date) || new Set<string>();
      const bookedCount = countByDate.get(date) || 0;
      const remaining = isClosed ? 0 : Math.max(0, MAX_DAILY_APPOINTMENTS - bookedCount);

      return {
        date,
        dayName,
        isClosed,
        closedReason: closedMap.get(date) || null,
        bookedCount,
        maxCount: MAX_DAILY_APPOINTMENTS,
        remaining,
        isFull: remaining === 0,
        slots: APPOINTMENT_SLOTS.map((slot) => ({
          slot,
          available: !isClosed && !bookedSlots.has(slot) && bookedCount < MAX_DAILY_APPOINTMENTS,
        })),
      };
    });

    res.status(200).json({
      slots: APPOINTMENT_SLOTS,
      maxDailyAppointments: MAX_DAILY_APPOINTMENTS,
      days,
    });
  } catch (error) {
    console.error('getPublicAvailability error', error);
    res.status(500).json({ error: 'Müsaitlik bilgileri alınamadı.' });
  }
};

export const getPublicInspectors = async (_req: Request, res: Response): Promise<void> => {
  try {
    await ensureOnce();
    const inspectors = await prisma.inspector.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    res.status(200).json(inspectors);
  } catch (error) {
    console.error('getPublicInspectors error', error);
    res.status(500).json({ error: 'Yetkili listesi alınamadı.' });
  }
};

export const getPublicBranches = async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureOnce();
    const city = typeof req.query.city === 'string' && req.query.city.trim() ? req.query.city.trim() : undefined;
    const branches = await prisma.partnerBranch.findMany({
      where: { isActive: true, ...(city ? { city } : {}) },
      orderBy: [{ city: 'asc' }, { district: 'asc' }, { title: 'asc' }],
    });
    res.status(200).json(branches);
  } catch (error) {
    console.error('getPublicBranches error', error);
    res.status(500).json({ error: 'Anlaşmalı şube listesi alınamadı.' });
  }
};

/* ---------------- ADMIN: DISTRICT PRICING ---------------- */

export const adminGetDistricts = async (_req: Request, res: Response): Promise<void> => {
  try {
    await ensureOnce();
    const districts = await prisma.districtPricing.findMany({
      include: {
        inspector: { select: { id: true, name: true, phone: true } },
        partnerBranch: { select: { id: true, title: true, city: true, district: true, address: true, phone: true } },
      },
      orderBy: [{ city: 'asc' }, { district: 'asc' }],
    });
    res.status(200).json(districts);
  } catch (error) {
    console.error('adminGetDistricts error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminCreateDistrict = async (req: Request, res: Response): Promise<void> => {
  try {
    const { city, district, price, inspectorId, partnerBranchId } = req.body;
    const cleanCity = typeof city === 'string' ? city.trim() : '';
    const cleanDistrict = typeof district === 'string' ? district.trim() : '';

    if (!cleanCity || !cleanDistrict) {
      res.status(400).json({ error: 'İl ve ilçe adı zorunludur.' });
      return;
    }

    const parsedPrice = price !== undefined ? Number(price) : 2000;
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      res.status(400).json({ error: 'Fiyat geçerli bir pozitif sayı olmalıdır.' });
      return;
    }

    const resolvedInspectorId = inspectorId !== undefined && inspectorId !== null && inspectorId !== ''
      ? Number(inspectorId)
      : null;
    const resolvedBranchId = partnerBranchId !== undefined && partnerBranchId !== null && partnerBranchId !== ''
      ? Number(partnerBranchId)
      : null;

    if (resolvedInspectorId !== null && isNaN(resolvedInspectorId)) {
      res.status(400).json({ error: 'Geçersiz yetkili ID.' });
      return;
    }
    if (resolvedBranchId !== null && isNaN(resolvedBranchId)) {
      res.status(400).json({ error: 'Geçersiz şube/firma ID.' });
      return;
    }

    const created = await prisma.districtPricing.upsert({
      where: { city_district: { city: cleanCity, district: cleanDistrict } },
      update: {
        price: parsedPrice,
        isActive: true,
        inspectorId: resolvedInspectorId,
        partnerBranchId: resolvedBranchId,
      },
      create: {
        city: cleanCity,
        district: cleanDistrict,
        price: parsedPrice,
        isActive: true,
        inspectorId: resolvedInspectorId,
        partnerBranchId: resolvedBranchId,
      },
      include: {
        inspector: { select: { id: true, name: true, phone: true } },
        partnerBranch: { select: { id: true, title: true, city: true, district: true, address: true, phone: true } },
      },
    });

    res.status(201).json({ message: 'İl / ilçe eklendi.', district: created });
  } catch (error) {
    console.error('adminCreateDistrict error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminUpdateDistrict = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Geçersiz ilçe ID.' });
      return;
    }

    const { price, isActive, inspectorId, partnerBranchId } = req.body;
    const data: {
      price?: number;
      isActive?: boolean;
      inspectorId?: number | null;
      partnerBranchId?: number | null;
    } = {};

    if (price !== undefined) {
      const parsed = Number(price);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        res.status(400).json({ error: 'Fiyat geçerli bir pozitif sayı olmalıdır.' });
        return;
      }
      data.price = parsed;
    }
    if (typeof isActive === 'boolean') {
      data.isActive = isActive;
    }
    if (inspectorId !== undefined) {
      if (inspectorId === null || inspectorId === '') {
        data.inspectorId = null;
      } else {
        const parsed = Number(inspectorId);
        if (isNaN(parsed)) {
          res.status(400).json({ error: 'Geçersiz yetkili ID.' });
          return;
        }
        data.inspectorId = parsed;
      }
    }
    if (partnerBranchId !== undefined) {
      if (partnerBranchId === null || partnerBranchId === '') {
        data.partnerBranchId = null;
      } else {
        const parsed = Number(partnerBranchId);
        if (isNaN(parsed)) {
          res.status(400).json({ error: 'Geçersiz şube/firma ID.' });
          return;
        }
        data.partnerBranchId = parsed;
      }
    }

    const updated = await prisma.districtPricing.update({
      where: { id },
      data,
      include: {
        inspector: { select: { id: true, name: true, phone: true } },
        partnerBranch: { select: { id: true, title: true, city: true, district: true, address: true, phone: true } },
      },
    });
    res.status(200).json({ message: 'İlçe bilgileri güncellendi.', district: updated });
  } catch (error) {
    console.error('adminUpdateDistrict error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminDeleteDistrict = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Geçersiz ilçe ID.' });
      return;
    }
    await prisma.districtPricing.delete({ where: { id } });
    res.status(200).json({ message: 'İl / ilçe silindi.' });
  } catch (error) {
    console.error('adminDeleteDistrict error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/* ---------------- ADMIN: CLOSED DATES ---------------- */

export const adminGetClosedDates = async (_req: Request, res: Response): Promise<void> => {
  try {
    const rows = await prisma.closedDate.findMany({ orderBy: { date: 'asc' } });
    res.status(200).json(rows);
  } catch (error) {
    console.error('adminGetClosedDates error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminAddClosedDate = async (req: Request, res: Response): Promise<void> => {
  try {
    const { date, reason } = req.body;
    const cleanDate = typeof date === 'string' ? date.trim() : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      res.status(400).json({ error: 'Tarih YYYY-AA-GG formatında olmalıdır (ör: 2027-01-09).' });
      return;
    }
    if (!isWeekendDate(cleanDate)) {
      res.status(400).json({ error: 'Yalnızca Cumartesi veya Pazar günleri kapatılabilir.' });
      return;
    }

    const created = await prisma.closedDate.upsert({
      where: { date: cleanDate },
      update: { reason: typeof reason === 'string' && reason.trim() ? reason.trim() : null },
      create: {
        date: cleanDate,
        reason: typeof reason === 'string' && reason.trim() ? reason.trim() : null,
      },
    });
    res.status(201).json({ message: 'Muayene günü kapatıldı.', closedDate: created });
  } catch (error) {
    console.error('adminAddClosedDate error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminDeleteClosedDate = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Geçersiz kayıt ID.' });
      return;
    }
    await prisma.closedDate.delete({ where: { id } });
    res.status(200).json({ message: 'Muayene günü tekrar açıldı.' });
  } catch (error) {
    console.error('adminDeleteClosedDate error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/* ---------------- ADMIN: INSPECTORS (ÖN EKSPERTİZ YETKİLİLERİ) ---------------- */

export const adminGetInspectors = async (_req: Request, res: Response): Promise<void> => {
  try {
    await ensureOnce();
    const inspectors = await prisma.inspector.findMany({
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    res.status(200).json(inspectors);
  } catch (error) {
    console.error('adminGetInspectors error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminCreateInspector = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, phone, isDefault } = req.body;
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) {
      res.status(400).json({ error: 'Yetkili adı soyadı zorunludur.' });
      return;
    }

    const inspector = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.inspector.updateMany({ data: { isDefault: false } });
      }
      return tx.inspector.create({
        data: {
          name: cleanName,
          phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
          isDefault: Boolean(isDefault),
          isActive: true,
        },
      });
    });

    res.status(201).json({ message: 'Ön ekspertiz yetkilisi eklendi.', inspector });
  } catch (error) {
    console.error('adminCreateInspector error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminUpdateInspector = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Geçersiz yetkili ID.' });
      return;
    }
    const { name, phone, isDefault, isActive } = req.body;

    const inspector = await prisma.$transaction(async (tx) => {
      if (isDefault === true) {
        await tx.inspector.updateMany({ data: { isDefault: false } });
      }
      const data: any = {};
      if (typeof name === 'string' && name.trim()) data.name = name.trim();
      if (phone !== undefined) data.phone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;
      if (typeof isDefault === 'boolean') data.isDefault = isDefault;
      if (typeof isActive === 'boolean') data.isActive = isActive;

      return tx.inspector.update({ where: { id }, data });
    });

    res.status(200).json({ message: 'Yetkili güncellendi.', inspector });
  } catch (error) {
    console.error('adminUpdateInspector error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminDeleteInspector = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Geçersiz yetkili ID.' });
      return;
    }
    await prisma.inspector.delete({ where: { id } });
    res.status(200).json({ message: 'Yetkili silindi.' });
  } catch (error) {
    console.error('adminDeleteInspector error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/* ---------------- ADMIN: PARTNER BRANCHES (ANLAŞMALI FULL EKSPERTİZ ŞUBELERİ) ---------------- */

export const adminGetBranches = async (_req: Request, res: Response): Promise<void> => {
  try {
    await ensureOnce();
    const branches = await prisma.partnerBranch.findMany({
      orderBy: [{ city: 'asc' }, { district: 'asc' }, { title: 'asc' }],
    });
    res.status(200).json(branches);
  } catch (error) {
    console.error('adminGetBranches error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminCreateBranch = async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, city, district, address, phone } = req.body;
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanCity = typeof city === 'string' && city.trim() ? city.trim() : SUPPORTED_CITY;
    const cleanDistrict = typeof district === 'string' ? district.trim() : '';
    const cleanAddress = typeof address === 'string' ? address.trim() : '';

    if (!cleanTitle || !cleanDistrict || !cleanAddress) {
      res.status(400).json({ error: 'Ünvan, ilçe ve adres zorunludur.' });
      return;
    }

    const branch = await prisma.partnerBranch.create({
      data: {
        title: cleanTitle,
        city: cleanCity,
        district: cleanDistrict,
        address: cleanAddress,
        phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
        isActive: true,
      },
    });
    res.status(201).json({ message: 'Anlaşmalı şube eklendi.', branch });
  } catch (error) {
    console.error('adminCreateBranch error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminUpdateBranch = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Geçersiz şube ID.' });
      return;
    }
    const { title, city, district, address, phone, isActive } = req.body;
    const data: any = {};
    if (typeof title === 'string' && title.trim()) data.title = title.trim();
    if (typeof city === 'string' && city.trim()) data.city = city.trim();
    if (typeof district === 'string' && district.trim()) data.district = district.trim();
    if (typeof address === 'string' && address.trim()) data.address = address.trim();
    if (phone !== undefined) data.phone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;
    if (typeof isActive === 'boolean') data.isActive = isActive;

    const branch = await prisma.partnerBranch.update({ where: { id }, data });
    res.status(200).json({ message: 'Şube güncellendi.', branch });
  } catch (error) {
    console.error('adminUpdateBranch error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const adminDeleteBranch = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Geçersiz şube ID.' });
      return;
    }
    await prisma.partnerBranch.delete({ where: { id } });
    res.status(200).json({ message: 'Şube silindi.' });
  } catch (error) {
    console.error('adminDeleteBranch error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
