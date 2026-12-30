import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { SETTING_DEFAULTS } from '../utils/settings';
import { notifyAdmins, notifyUser } from '../services/notify.service';

const ALLOWED_PUBLIC_SETTINGS = ['subscription_fee', 'bank_title', 'bank_iban'];
const DEFAULT_SUBSCRIPTION_FEE = 1500;
const RECEIPT_REGEX = /^(https?:\/\/|\/uploads\/)/i;

const getSubscriptionFee = async (): Promise<number> => {
    const setting = await prisma.systemSetting.findUnique({ where: { key: 'subscription_fee' } });
    const parsed = parseFloat(setting?.value || '');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SUBSCRIPTION_FEE;
};

/** Araç sahibi ödeme ekranı için güncel ücretler ve havale bilgileri */
export const getPublicPaymentSettings = async (req: Request, res: Response): Promise<void> => {
    try {
        const settings = await prisma.systemSetting.findMany({
            where: { key: { in: ['pre_expertise_fee', 'detailed_expertise_fee', 'bank_title', 'bank_iban'] } }
        });
        const map: Record<string, string> = {
            pre_expertise_fee: String(SETTING_DEFAULTS.pre_expertise_fee),
            detailed_expertise_fee: String(SETTING_DEFAULTS.detailed_expertise_fee),
            bank_title: '',
            bank_iban: ''
        };
        settings.forEach((s) => { map[s.key] = s.value; });
        res.json(map);
    } catch (error) {
        console.error('getPublicPaymentSettings error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Araç sahibinin ön (veya detaylı) ekspertiz talebi için havale/EFT ödeme bildirimi.
 * Tutar istemciden alınmaz; talebin oluşturulduğu andaki ücret ayarından (request.price) kullanılır.
 */
export const initiateRequestPayment = async (req: Request, res: Response): Promise<void> => {
    try {
        const { userId, role } = (req as any).user;
        if (role !== 'USER') {
            res.status(403).json({ error: 'Yalnızca araç sahipleri ekspertiz ödemesi gönderebilir.' });
            return;
        }

        const { requestId, notes, receiptUrl } = req.body;

        if (!requestId) {
            res.status(400).json({ error: 'requestId zorunludur.' });
            return;
        }
        if (!receiptUrl || typeof receiptUrl !== 'string' || !RECEIPT_REGEX.test(receiptUrl.trim())) {
            res.status(400).json({ error: 'Havale/EFT ödemeleri için geçerli bir dekont görseli zorunludur.' });
            return;
        }

        const request = await prisma.expertiseRequest.findUnique({
            where: { id: Number(requestId) },
            include: { selectedExpert: { select: { id: true, name: true, companyName: true } } }
        });

        if (!request) {
            res.status(404).json({ error: 'Talep bulunamadı.' });
            return;
        }
        if (request.userId !== userId) {
            res.status(403).json({ error: 'Bu talep size ait değil.' });
            return;
        }
        if (request.status === 'CANCELLED') {
            res.status(400).json({ error: 'İptal edilmiş talep için ödeme gönderilemez.' });
            return;
        }
        if (request.isPaid) {
            res.status(400).json({ error: 'Bu talebin ödemesi zaten onaylanmış.' });
            return;
        }
        if (!request.selectedExpertId || !request.price || !request.selectedExpert) {
            res.status(400).json({ error: 'Bu talep için firmaya ödenecek bir ekspertiz ücreti tanımlı değil.' });
            return;
        }

        const pending = await prisma.payment.findFirst({
            where: {
                requestId: request.id,
                purpose: { in: ['PRE_EXPERTISE', 'DETAILED_EXPERTISE'] },
                status: 'PENDING'
            }
        });
        if (pending) {
            res.status(409).json({ error: 'Bu talep için zaten onay bekleyen bir ödeme bildiriminiz var. Lütfen yönetici onayını bekleyin.' });
            return;
        }

        const purpose = request.requestType === 'DETAILED' ? 'DETAILED_EXPERTISE' : 'PRE_EXPERTISE';
        const payment = await prisma.payment.create({
            data: {
                userId,
                method: 'TRANSFER',
                amount: request.price,
                status: 'PENDING',
                purpose,
                requestId: request.id,
                notes: typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 500) : 'Havale Bildirimi',
                receiptUrl: receiptUrl.trim()
            }
        });

        const buyer = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
        const firmName = request.selectedExpert.companyName || request.selectedExpert.name;
        const kindLabel = request.requestType === 'DETAILED' ? 'Detaylı ekspertiz' : 'Ön ekspertiz';

        notifyAdmins(
            '🧾 Ekspertiz ödeme bildirimi',
            `${buyer?.name || 'Araç sahibi'} — "${request.title}" için ${request.price} ₺ ${kindLabel.toLowerCase()} ödemesi gönderdi (Firma: ${firmName}). Dekontu kontrol edip onaylayın.`,
            { requestId: request.id, tab: 'PAYMENTS' }
        );
        notifyUser(
            userId,
            'Ödeme bildiriminiz alındı 🧾',
            `"${request.title}" için ${request.price} ₺ ödeme bildiriminiz yönetici onayına gönderildi. Onaylandığında ${firmName} bilgilendirilecek.`,
            { requestId: request.id }
        );

        res.status(201).json({
            message: 'Ödeme bildiriminiz alındı. Yönetici onayından sonra talebiniz ekspertiz firmasına iletilecektir.',
            payment
        });
    } catch (error) {
        console.error('initiateRequestPayment error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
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
