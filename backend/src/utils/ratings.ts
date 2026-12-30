import { prisma } from '../lib/prisma';

export type RatingSummary = { ratingAvg: number | null; ratingCount: number };

/** Verilen uzmanların ortalama puan ve değerlendirme sayılarını tek sorguda döner. */
export const getExpertRatingsMap = async (expertIds: number[]): Promise<Record<number, RatingSummary>> => {
    const uniqueIds = Array.from(new Set(expertIds.filter((id) => Number.isFinite(id))));
    const map: Record<number, RatingSummary> = {};
    uniqueIds.forEach((id) => {
        map[id] = { ratingAvg: null, ratingCount: 0 };
    });
    if (uniqueIds.length === 0) return map;

    const groups = await prisma.review.groupBy({
        by: ['expertId'],
        where: { expertId: { in: uniqueIds } },
        _avg: { rating: true },
        _count: { _all: true }
    });

    groups.forEach((group) => {
        const avg = typeof group._avg.rating === 'number' ? Math.round(group._avg.rating * 10) / 10 : null;
        map[group.expertId] = { ratingAvg: avg, ratingCount: group._count._all };
    });

    return map;
};

export const getExpertRating = async (expertId: number): Promise<RatingSummary> => {
    const map = await getExpertRatingsMap([expertId]);
    return map[expertId] || { ratingAvg: null, ratingCount: 0 };
};
