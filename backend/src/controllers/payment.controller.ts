import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const ALLOWED_PUBLIC_SETTINGS = ['subscription_fee', 'bank_title', 'bank_iban'];
const DEFAULT_SUBSCRIPTION_FEE = 1500;

const getSubscriptionFee = async (): Promise<number> => {
    const setting = await prisma.systemSetting.findUnique({ where: { key: 'subscription_fee' } });
    const parsed = parseFloat(setting?.value || '');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SUBSCRIPTION_FEE;
};

export const getExpertSubscriptionStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user.userId;
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { subscriptionActive: true, subscriptionEndDate: true }
        });

        const settings = await prisma.systemSetting.findMany({
            where: { key: { in: ALLOWED_PUBLIC_SETTINGS } }
        });
        const settingsMap: Record<string, string> = settings.reduce((acc: Record<string, string>, s) => {
            acc[s.key] = s.value;
            return acc;
        }, {});
        if (!settingsMap.subscription_fee) {
            settingsMap.subscription_fee = String(DEFAULT_SUBSCRIPTION_FEE);
        }

        res.json({ status: user, settings: settingsMap });
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};

// Kart ile ödeme entegrasyonu bulunmadığından yalnızca havale/EFT (dekont onaylı) akışı desteklenir.
// Tutar istemciden alınmaz, sunucudaki abonelik ücreti ayarından belirlenir.
export const initiatePayment = async (req: Request, res: Response): Promise<void> => {
    try {
        const { userId, role } = (req as any).user;
        if (role !== 'EXPERT') {
            res.status(403).json({ error: 'Yalnızca uzman hesapları abonelik ödemesi başlatabilir.' });
            return;
        }

        const { method, notes, receiptUrl } = req.body;

        if (method !== 'TRANSFER') {
            res.status(400).json({ error: 'Kart ile ödeme şu anda kullanılamıyor. Lütfen havale/EFT yöntemini kullanınız.' });
            return;
        }

        if (!receiptUrl || typeof receiptUrl !== 'string' || !/^(https?:\/\/|\/uploads\/)/i.test(receiptUrl.trim())) {
            res.status(400).json({ error: 'Havale/EFT ödemeleri için geçerli bir dekont görseli zorunludur.' });
            return;
        }

        const amount = await getSubscriptionFee();

        const payment = await prisma.payment.create({
            data: {
                userId,
                method: 'TRANSFER',
                amount,
                status: 'PENDING',
                notes: typeof notes === 'string' ? notes.slice(0, 500) : 'Havale Bildirimi',
                receiptUrl: receiptUrl.trim()
            }
        });

        res.status(201).json({
            message: 'Ödeme bildiriminiz alındı. Yönetici onayından sonra aboneliğiniz aktive edilecektir.',
            payment
        });
    } catch (error) {
        console.error('initiatePayment error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getMyPayments = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user.userId;
        const payments = await prisma.payment.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' }
        });
        res.json(payments);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};
