import { prisma } from '../lib/prisma';
import {
  SUPPORTED_CITY,
  ISTANBUL_DISTRICTS,
  DEFAULT_DISTRICT_PRICE,
  DEFAULT_INSPECTOR_NAME,
  HAYRINIGOR_ISTANBUL_BRANCHES,
} from './istanbul';

export const ensureBookingDefaults = async (): Promise<void> => {
  // 1. 39 İstanbul ilçesi (eksik olanları 2000 ₺ ile ekle)
  for (const district of ISTANBUL_DISTRICTS) {
    await prisma.districtPricing.upsert({
      where: { city_district: { city: SUPPORTED_CITY, district } },
      update: {},
      create: {
        city: SUPPORTED_CITY,
        district,
        price: DEFAULT_DISTRICT_PRICE,
        isActive: true,
      },
    });
  }

  // 2. Varsayılan ön ekspertiz yetkilisi: Burhan Fidan
  const inspectorCount = await prisma.inspector.count();
  if (inspectorCount === 0) {
    await prisma.inspector.create({
      data: {
        name: DEFAULT_INSPECTOR_NAME,
        isDefault: true,
        isActive: true,
      },
    });
  }

  // 3. İstanbul Hayrını Gör anlaşmalı şubeleri
  const branchCount = await prisma.partnerBranch.count();
  if (branchCount === 0) {
    await prisma.partnerBranch.createMany({
      data: HAYRINIGOR_ISTANBUL_BRANCHES.map((b) => ({
        title: b.title,
        city: b.city,
        district: b.district,
        address: b.address,
        phone: b.phone,
        isActive: true,
      })),
    });
  }
};
