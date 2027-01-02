import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { createReportPDFBuffer } from '../services/pdf.service';
import { notifyAdmins, notifyUser } from '../services/notify.service';
import { getNumberSetting, getPayoutSettingKey } from '../utils/settings';
import { getExpertRating } from '../utils/ratings';

export const createReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const expertId = req.user?.userId;
        const {
            requestId,
            content,
            documentUrls,
            vehicleParts,
            redirectedTo,
            redirectReason,
            authorizedName,
            detailedOfferNote,
            detailedOfferLink
        } = req.body;

        if (!requestId || !content) {
            res.status(400).json({ error: 'requestId and content are required' });
            return;
        }

        const request = await prisma.expertiseRequest.findUnique({
            where: { id: Number(requestId) },
            include: { inspector: { select: { name: true } } }
        });

        if (!request || request.selectedExpertId !== expertId) {
            res.status(403).json({ error: 'Access denied. You are not the selected expert for this request' });
            return;
        }

        if (request.status !== 'ACCEPTED') {
            res.status(400).json({ error: 'Cannot create report. Request is not in ACCEPTED state' });
            return;
        }

        const existingReport = await prisma.report.findUnique({
            where: { requestId: Number(requestId) }
        });

        if (existingReport) {
             res.status(400).json({ error: 'Report already exists for this request. Use update route instead.' });
             return;
        }

        const expert = await prisma.user.findUnique({
            where: { id: expertId as number },
            select: { name: true, companyName: true }
        });

        const cleanRedirectedTo = typeof redirectedTo === 'string' ? redirectedTo.trim() : '';
        const isRedirecting = cleanRedirectedTo.length > 0;
        const cleanRedirectReason = typeof redirectReason === 'string' ? redirectReason.trim() : '';

        // Rapor anteti firma ünvanıyla düzenlenir; rapor sonunda sağ altta yetkili kişinin adı (varsayılan: Burhan Fidan) yer alır
        const cleanAuthorized = typeof authorizedName === 'string' ? authorizedName.trim() : '';
        const defaultInspector = request.inspector?.name || (await prisma.inspector.findFirst({
            where: { isActive: true },
            orderBy: [{ isDefault: 'desc' }, { id: 'asc' }],
            select: { name: true }
        }))?.name || 'Burhan Fidan';
        const cleanOfferNote = typeof detailedOfferNote === 'string' ? detailedOfferNote.trim() : '';
        const cleanOfferLink = typeof detailedOfferLink === 'string' ? detailedOfferLink.trim() : '';
        const hasDetailedOffer = request.requestType === 'PRE' && Boolean(cleanOfferNote || cleanOfferLink);

        // Rapor teslim edildiğinde firmanın bakiyesi "bekleyen" olarak oluşturulur (anlaşılan tutar ayardan alınır)
        const payoutSettingKey = getPayoutSettingKey(request.requestType);
        const payoutAmount = await getNumberSetting(payoutSettingKey);

        // Rapor oluşturma ve talep durumu güncellemesi tek transaction içinde yapılır (kısmi veri oluşmaz)
        const [report] = await prisma.$transaction([
            prisma.report.create({
                data: {
                    requestId: Number(requestId),
                    expertId: expertId as number,
                    content,
                    documentUrls,
                    vehicleParts: vehicleParts || null, // Optional detailed parts data
                    authorizedName: cleanAuthorized || defaultInspector || expert?.name || '',
                    detailedOfferNote: hasDetailedOffer ? cleanOfferNote || null : null,
                    detailedOfferLink: hasDetailedOffer ? cleanOfferLink || null : null,
                    detailedOfferStatus: hasDetailedOffer ? 'PROPOSED' : 'NONE'
                }
            }),
            prisma.expertiseRequest.update({
                where: { id: Number(requestId) },
                data: isRedirecting
                    ? {
                        status: 'REDIRECTED',
                        isRedirected: true,
                        redirectedTo: cleanRedirectedTo,
                        redirectReason: cleanRedirectReason || null
                    }
                    : { status: 'COMPLETED' }
            }),
            prisma.expertBalance.create({
                data: {
                    expertId: expertId as number,
                    requestId: Number(requestId),
                    amount: payoutAmount,
                    status: 'PENDING'
                }
            })
        ]);

        const firmName = expert?.companyName || expert?.name || 'Ekspertiz firması';
        const isDetailed = request.requestType === 'DETAILED';

        // Araç sahibine raporun tamamlandığı bildirimi
        if (isRedirecting) {
            notifyUser(
                request.userId,
                'Ekspertiz Yönlendirmesi Yapıldı 📍',
                `"${request.title}" talebiniz ${cleanRedirectedTo} adresine yönlendirildi. Detaylar için uygulamayı inceleyin.`,
                { requestId: request.id }
            );
        } else {
            notifyUser(
                request.userId,
                isDetailed ? 'Detaylı Ekspertiz Raporunuz Hazır! 📄' : 'Ön Ekspertiz Raporunuz Hazır! 📄',
                `"${request.title}" için ${firmName} tarafından hazırlanan raporunuz sisteme yüklendi. Raporu inceleyip onaylayabilir veya reddedebilirsiniz.`,
                { requestId: request.id }
            );
        }

        // Admin'e rapor bildirimi (bakiye bekleyenlere düşer)
        notifyAdmins(
            '📄 Ekspertiz raporu sisteme düştü',
            `${firmName} — "${request.title}" raporunu teslim etti. Bekleyen bakiye: ${payoutAmount} ₺`,
            { requestId: request.id, tab: 'BALANCES' }
        );

        res.status(201).json({ message: 'Report created successfully', report });
    } catch (error) {
        console.error('createReport error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const updateReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const expertId = req.user?.userId;
        const { id } = req.params;
        const { content, documentUrls, vehicleParts, authorizedName, detailedOfferNote, detailedOfferLink } = req.body;

        const report = await prisma.report.findUnique({
            where: { id: Number(id) },
            include: { request: { select: { id: true, requestType: true, userId: true, title: true } } }
        });

        if (!report || report.expertId !== expertId) {
             res.status(403).json({ error: 'Access denied or report not found' });
             return;
        }

        if (report.buyerApprovedAt) {
            res.status(400).json({ error: 'Alıcı tarafından onaylanmış rapor düzenlenemez.' });
            return;
        }

        if (typeof content !== 'string' || !content.trim()) {
            res.status(400).json({ error: 'Rapor içeriği boş olamaz.' });
            return;
        }

        const data: Record<string, any> = {
            content,
            documentUrls,
            vehicleParts: vehicleParts !== undefined ? vehicleParts : report.vehicleParts
        };

        if (authorizedName !== undefined) {
            data.authorizedName = String(authorizedName || '').trim();
        }
        if (detailedOfferNote !== undefined || detailedOfferLink !== undefined) {
            const cleanNote = typeof detailedOfferNote === 'string' ? detailedOfferNote.trim() : '';
            const cleanLink = typeof detailedOfferLink === 'string' ? detailedOfferLink.trim() : '';
            const hasOffer = report.request.requestType === 'PRE' && Boolean(cleanNote || cleanLink);
            data.detailedOfferNote = hasOffer ? cleanNote || null : null;
            data.detailedOfferLink = hasOffer ? cleanLink || null : null;
            data.detailedOfferStatus = hasOffer ? 'PROPOSED' : 'NONE';
        }
        // Rapor güncellendiğinde alıcının önceki onay/red kararı sıfırlanır
        data.buyerApprovedAt = null;
        data.buyerRejectedAt = null;
        data.buyerNote = null;

        const updatedReport = await prisma.report.update({
            where: { id: Number(id) },
            data
        });

        // Rapor güncellendiğinde araç sahibi yeniden incelemesi için bilgilendirilir
        notifyUser(
            report.request.userId,
            '📄 Rapor güncellendi',
            `"${report.request.title}" için ekspertiz raporu güncellendi. Lütfen tekrar inceleyip onaylayın veya reddedin.`,
            { requestId: report.requestId }
        );

        res.status(200).json({ message: 'Report updated successfully', report: updatedReport });
    } catch (error) {
        console.error('updateReport error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

export const getReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const role = req.user?.role;
        const requestIdNum = Number(req.params.requestId);

        if (isNaN(requestIdNum)) {
            res.status(400).json({ error: 'Invalid requestId' });
            return;
        }

        const report = await prisma.report.findUnique({
            where: { requestId: requestIdNum },
            include: {
                expert: { select: { id: true, name: true, phone: true, companyName: true, city: true } },
                request: {
                    select: {
                        id: true,
                        userId: true,
                        title: true,
                        plate: true,
                        chassisNumber: true,
                        location: true,
                        status: true,
                        requestType: true,
                        vehicleInfo: true,
                        vehicleUrl: true,
                        description: true,
                        isRedirected: true,
                        redirectedTo: true,
                        redirectReason: true,
                        review: { select: { id: true, rating: true, comment: true, createdAt: true } },
                        detailedRequests: {
                            select: { id: true, status: true, isPaid: true, price: true, createdAt: true },
                            orderBy: { createdAt: 'desc' }
                        }
                    }
                }
            }
        });

        if (!report) {
             res.status(404).json({ error: 'Report not found' });
             return;
        }

        // Only ADMIN, the EXPERT who created it, or the USER who requested it can see the report
        if (role !== 'ADMIN' && report.expertId !== userId && report.request.userId !== userId) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        // Firma puanı rapor başlığında gösterilir
        const ratingSummary = await getExpertRating(report.expert.id);

        res.status(200).json({
            ...report,
            expert: { ...report.expert, ...ratingSummary }
        });
    } catch (error) {
        console.error('getReport error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getReportPDF = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const role = req.user?.role;
        const { requestId } = req.params;
        const requestIdNum = Number(requestId);

        if (isNaN(requestIdNum)) {
            res.status(400).json({ error: 'Invalid requestId' });
            return;
        }

        const report = await prisma.report.findUnique({
            where: { requestId: requestIdNum },
            include: {
                expert: { select: { name: true, phone: true, companyName: true, city: true, taxOffice: true, taxNumber: true } },
                request: { 
                  include: { 
                    user: { select: { name: true, phone: true } }
                  } 
                }
            }
        });

        if (!report) {
             res.status(404).json({ error: 'Report not found' });
             return;
        }

        if (role !== 'ADMIN' && report.expertId !== userId && report.request.userId !== userId) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const pdfBuffer = await createReportPDFBuffer(report);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename=report_${requestId}.pdf`);
        res.send(pdfBuffer);
    } catch (error: any) {
        console.error('getReportPDF error', error);
        res.status(500).json({ error: 'Internal server error', details: error.message });
    }
}

/**
 * Araç sahibi raporu okuduktan sonra onaylar veya reddeder.
 * Onay/red durumunda admin'e (bakiye ödemesi için) ve ekspertiz firmasına bildirim gider.
 */
export const buyerDecision = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const requestIdNum = Number(req.params.requestId);
        const { approved, note } = req.body || {};

        if (!userId) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (isNaN(requestIdNum)) {
            res.status(400).json({ error: 'Invalid requestId' });
            return;
        }
        if (typeof approved !== 'boolean') {
            res.status(400).json({ error: 'approved alanı boolean olmalıdır.' });
            return;
        }

        const report = await prisma.report.findUnique({
            where: { requestId: requestIdNum },
            include: {
                request: { select: { id: true, userId: true, title: true, status: true } },
                expert: { select: { id: true, name: true, companyName: true } }
            }
        });

        if (!report) {
            res.status(404).json({ error: 'Report not found' });
            return;
        }
        if (report.request.userId !== userId) {
            res.status(403).json({ error: 'Sadece kendi talebinizin raporunu değerlendirebilirsiniz.' });
            return;
        }
        if (report.request.status !== 'COMPLETED' && report.request.status !== 'REDIRECTED') {
            res.status(400).json({ error: 'Rapor henüz tamamlanmamış.' });
            return;
        }
        if (approved && report.buyerApprovedAt) {
            res.status(200).json({ message: 'Rapor zaten onaylanmış.', report });
            return;
        }

        const updatedReport = await prisma.report.update({
            where: { requestId: requestIdNum },
            data: approved
                ? { buyerApprovedAt: new Date(), buyerRejectedAt: null, buyerNote: typeof note === 'string' ? note.slice(0, 500) : null }
                : { buyerRejectedAt: new Date(), buyerApprovedAt: null, buyerNote: typeof note === 'string' ? note.slice(0, 500) : null }
        });

        const firmName = report.expert.companyName || report.expert.name || 'Ekspertiz firması';
        const reportKind = report.request.title || 'Ekspertiz raporu';

        if (approved) {
            notifyAdmins(
                '✅ Alıcı raporu onayladı — bakiye hazır',
                `${firmName} firmasının "${reportKind}" raporu alıcı tarafından onaylandı. Eksper bakiyesini havale edebilirsiniz.`,
                { requestId: report.requestId, tab: 'BALANCES' }
            );
            notifyUser(
                report.expertId,
                'Alıcı raporu onayladı ✅',
                `"${reportKind}" için hazırladığınız rapor alıcı tarafından onaylandı.`,
                { requestId: report.requestId }
            );
        } else {
            notifyAdmins(
                '⚠️ Alıcı raporu reddetti',
                `${firmName} — "${reportKind}" raporu alıcı tarafından reddedildi.`,
                { requestId: report.requestId, tab: 'BALANCES' }
            );
            notifyUser(
                report.expertId,
                'Alıcı raporu reddetti ⚠️',
                `"${reportKind}" için hazırladığınız rapor alıcı tarafından reddedildi.`,
                { requestId: report.requestId }
            );
        }

        res.status(200).json({
            message: approved ? 'Rapor onaylandı.' : 'Rapor reddedildi.',
            report: updatedReport
        });
    } catch (error) {
        console.error('buyerDecision error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
