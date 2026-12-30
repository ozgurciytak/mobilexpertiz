import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { RequestStatus } from '@prisma/client';
import { createRequestDetailPDFBuffer } from '../services/pdf.service';
import { getNumberSetting, getFeeSettingKey } from '../utils/settings';
import { notifyAdmins, notifyUser } from '../services/notify.service';
import { getExpertRating } from '../utils/ratings';

export const createRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
       res.status(401).json({ error: 'Unauthorized' });
       return;
    }

    const { title, description, vehicleInfo, vehicleUrl, location, plate, chassisNumber, selectedExpertId } = req.body;

    if (!title || !description || !location) {
       res.status(400).json({ error: 'Title, description and location are required' });
       return;
    }

    // Bölgeden seçilen ekspertiz firması (yeni akış): talep doğrudan bu firmaya atanır,
    // ancak firma talebi ancak ön ekspertiz ücreti admin tarafından onaylandıktan sonra görebilir.
    let assignedExpertId: number | null = null;
    let price: number | null = null;
    if (selectedExpertId !== undefined && selectedExpertId !== null && selectedExpertId !== '') {
      const expert = await prisma.user.findUnique({ where: { id: Number(selectedExpertId) } });
      if (!expert || expert.role !== 'EXPERT' || !expert.isApproved || expert.isBlocked) {
        res.status(400).json({ error: 'Seçilen ekspertiz firması bulunamadı veya onaylı değil.' });
        return;
      }
      const now = new Date();
      const hasActiveSubscription = expert.subscriptionActive && (!expert.subscriptionEndDate || expert.subscriptionEndDate > now);
      if (!hasActiveSubscription) {
        res.status(400).json({ error: 'Seçilen ekspertiz firmasının aboneliği aktif değil. Lütfen farklı bir firma seçin.' });
        return;
      }
      assignedExpertId = expert.id;
      price = await getNumberSetting(getFeeSettingKey('PRE'));
    }

    const expertiseRequest = await prisma.expertiseRequest.create({
      data: {
        title,
        description,
        vehicleInfo,
        vehicleUrl: typeof vehicleUrl === 'string' && vehicleUrl.trim() ? vehicleUrl.trim() : null,
        location,
        plate,
        chassisNumber,
        userId,
        requestType: 'PRE',
        selectedExpertId: assignedExpertId,
        price,
        isPaid: false
      }
    });

    if (assignedExpertId) {
      notifyAdmins(
        '🆕 Yeni ön ekspertiz talebi oluşturuldu',
        `"${title}" için ön ekspertiz ücreti (${price} ₺) ödemesi bekleniyor.`,
        { requestId: expertiseRequest.id, tab: 'PAYMENTS' }
      );
    }

    res.status(201).json({
      message: 'Expertise request created successfully',
      request: expertiseRequest
    });
  } catch (error) {
    console.error('createRequest error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getMyRequests = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const role = req.user?.role;
        
        if (!userId) {
           res.status(401).json({ error: 'Unauthorized' });
           return;
        }
        
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let whereClause: any = {};
        
        if (role === 'USER') {
            whereClause = { userId };
        } else if (role === 'EXPERT') {
            // Firma yalnızca ödemesi onaylanmış (kendisine atanmış) işleri görür
            whereClause = { selectedExpertId: userId, isPaid: true };
        }

        const requests = await prisma.expertiseRequest.findMany({
            where: whereClause,
            include: {
                user: { select: { id: true, name: true, phone: true }},
                selectedExpert: { select: { id: true, name: true, phone: true, companyName: true }},
                quotes: { select: { id: true, status: true } },
                report: { select: { id: true, buyerApprovedAt: true, buyerRejectedAt: true, detailedOfferStatus: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        res.status(200).json(requests);
    } catch (error) {
        console.error('getMyRequests error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getAvailableRequests = async (req: Request, res: Response): Promise<void> => {
    try {
        const expertId = req.user?.userId;
        if (!expertId) {
           res.status(401).json({ error: 'Unauthorized' });
           return;
        }

        // Only Experts can view this
        if (req.user?.role !== 'EXPERT') {
            res.status(403).json({ error: 'Only experts can view available requests pool' });
            return;
        }

        const expert = await prisma.user.findUnique({ where: { id: expertId } });
        if (!expert?.isApproved) {
            res.status(403).json({ error: 'Your account is not approved yet' });
            return;
        }

        const now = new Date();
        if (!expert.subscriptionActive || (expert.subscriptionEndDate && expert.subscriptionEndDate <= now)) {
            res.status(403).json({
                error: 'Aboneliğiniz sona ermiş veya aktif değil. Talep havuzunu görmek için lütfen ödeme yapın.',
                requiresPayment: true
            });
            return;
        }

        // Uzmanın şehri tanımlı değilse eşleşen talep gösterilmez
        if (!expert.city) {
            res.status(200).json([]);
            return;
        }

        const whereClause: any = {
            status: 'PENDING',
            // Yeni akışta talepler önceden bir firmaya atanır; havuzda yalnızca atanmamış (eski akış) talepler listelenir
            selectedExpertId: null,
            isPaid: true,
            // 'contains' ile esnek eşleşme (örn: 'İstanbul' vs 'İstanbul - Kadıköy')
            location: {
                contains: expert.city,
                mode: 'insensitive'
            }
        };

        const requests = await prisma.expertiseRequest.findMany({
            where: whereClause,
            include: {
                quotes: { select: { id: true, price: true, status: true, expertId: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Müşteri bilgileri ve diğer uzmanların teklifleri paylaşılmaz; yalnızca talep özeti ve kendi teklifi döner
        const formattedRequests = requests.map(req => {
            const ownQuote = req.quotes.find(q => q.expertId === expertId) || null;
            return {
                id: req.id,
                title: req.title,
                description: req.description,
                vehicleInfo: req.vehicleInfo,
                location: req.location,
                plate: req.plate,
                chassisNumber: req.chassisNumber,
                status: req.status,
                createdAt: req.createdAt,
                quoteCount: req.quotes.length,
                hasQuoted: Boolean(ownQuote),
                myQuote: ownQuote ? { id: ownQuote.id, price: ownQuote.price, status: ownQuote.status } : null
            };
        });

        res.status(200).json(formattedRequests);
    } catch (error) {
        console.error('getAvailableRequests error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// Admin route to see ALL requests regardless of status
export const getAllRequestsAdmin = async (req: Request, res: Response): Promise<void> => {
    try {
        const requests = await prisma.expertiseRequest.findMany({
            include: {
                user: { select: { id: true, name: true }},
                selectedExpert: { select: { id: true, name: true }},
                quotes: { select: { id: true, price: true, expertId: true, status: true }}
            },
            orderBy: { createdAt: 'desc' }
        });

        res.status(200).json(requests);
    } catch (error) {
        console.error('getAllRequestsAdmin error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
export const getRequestDetail = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const userId = req.user?.userId;
        const role = req.user?.role;

        if (!userId) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }

        const requestId = Number(id);
        if (isNaN(requestId)) {
            res.status(400).json({ error: 'Invalid request ID' });
            return;
        }

        const request = await prisma.expertiseRequest.findUnique({
            where: { id: requestId },
            include: {
                user: { select: { id: true, name: true, phone: true, email: true, tcNo: true } },
                selectedExpert: { select: { id: true, name: true, phone: true, email: true, tcNo: true, companyName: true, city: true } },
                quotes: {
                    include: {
                        expert: { select: { id: true, name: true, phone: true, companyName: true } }
                    },
                    orderBy: { createdAt: 'desc' }
                },
                review: true,
                report: {
                    select: {
                        id: true,
                        authorizedName: true,
                        buyerApprovedAt: true,
                        buyerRejectedAt: true,
                        detailedOfferStatus: true,
                        detailedOfferNote: true,
                        detailedOfferLink: true
                    }
                },
                detailedRequests: {
                    select: { id: true, status: true, isPaid: true, price: true, requestType: true, createdAt: true },
                    orderBy: { createdAt: 'desc' }
                },
                payments: {
                    where: { purpose: { in: ['PRE_EXPERTISE', 'DETAILED_EXPERTISE'] } },
                    select: { id: true, status: true, amount: true, receiptUrl: true, notes: true, purpose: true, createdAt: true },
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        if (!request) {
            res.status(404).json({ error: 'Request not found' });
            return;
        }

        // Access Control
        // Users can only see their own requests
        if (role === 'USER' && request.userId !== userId) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        // Hide sensitive user info from experts if the request is not ACCEPTED by them
        // If status is PENDING/QUOTED, experts shouldn't see phone/email/tcNo
        if (role === 'EXPERT' && request.selectedExpertId !== userId) {
            request.user.phone = 'Gizli';
            request.user.email = 'Gizli';
            request.user.tcNo = 'Gizli';
            // Only show first letter and stars for name to maintain some privacy until approval
            if (request.user.name) {
                const nameParts = request.user.name.split(' ');
                request.user.name = nameParts.map(part => part.charAt(0) + '***').join(' ');
            }
        }

        if (request.selectedExpert) {
            const summary = await getExpertRating(request.selectedExpert.id);
            (request.selectedExpert as any).ratingAvg = summary.ratingAvg;
            (request.selectedExpert as any).ratingCount = summary.ratingCount;
        }

        res.status(200).json(request);
    } catch (error) {
        console.error('getRequestDetail error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const redirectRequest = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { redirectedTo, redirectReason } = req.body;
        const userId = req.user?.userId;
        const role = req.user?.role;

        if (!userId) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }

        if (!redirectedTo) {
            res.status(400).json({ error: 'Redirection location (redirectedTo) is required' });
            return;
        }

        const requestId = Number(id);
        if (isNaN(requestId)) {
            res.status(400).json({ error: 'Invalid request ID' });
            return;
        }

        const request = await prisma.expertiseRequest.findUnique({
            where: { id: requestId }
        });

        if (!request) {
            res.status(404).json({ error: 'Request not found' });
            return;
        }

        // Only assigned expert or admin can redirect
        if (role !== 'ADMIN' && request.selectedExpertId !== userId) {
            res.status(403).json({ error: 'Access denied. Only assigned expert or admin can redirect.' });
            return;
        }

        const updatedRequest = await prisma.expertiseRequest.update({
            where: { id: requestId },
            data: {
                status: 'REDIRECTED',
                isRedirected: true,
                redirectedTo,
                redirectReason
            }
        });

        res.status(200).json({
            message: 'Request redirected successfully',
            request: updatedRequest
        });
    } catch (error) {
        console.error('redirectRequest error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const cancelRequest = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const requestId = Number(req.params.id);

        if (!userId) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (isNaN(requestId)) {
            res.status(400).json({ error: 'Invalid request ID' });
            return;
        }

        const request = await prisma.expertiseRequest.findUnique({ where: { id: requestId } });
        if (!request) {
            res.status(404).json({ error: 'Request not found' });
            return;
        }
        if (request.userId !== userId) {
            res.status(403).json({ error: 'Sadece kendi talebinizi iptal edebilirsiniz.' });
            return;
        }
        if (request.status !== 'PENDING' && request.status !== 'QUOTED') {
            res.status(400).json({ error: 'Sadece bekleyen veya teklif alınmış talepler iptal edilebilir.' });
            return;
        }

        const [, , updatedRequest] = await prisma.$transaction([
            prisma.quote.updateMany({
                where: { requestId, status: 'PENDING' },
                data: { status: 'REJECTED' }
            }),
            // Talep iptal edilince onay bekleyen ekspertiz ödeme bildirimleri de reddedilir
            prisma.payment.updateMany({
                where: {
                    requestId,
                    status: 'PENDING',
                    purpose: { in: ['PRE_EXPERTISE', 'DETAILED_EXPERTISE'] }
                },
                data: { status: 'REJECTED' }
            }),
            prisma.expertiseRequest.update({
                where: { id: requestId },
                data: { status: 'CANCELLED' }
            })
        ]);

        res.status(200).json({ message: 'Talep iptal edildi.', request: updatedRequest });
    } catch (error) {
        console.error('cancelRequest error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getRequestDetailPDF = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const role = req.user?.role;
        const requestId = Number(req.params.id);

        if (isNaN(requestId)) {
            res.status(400).json({ error: 'Invalid request ID' });
            return;
        }

        const request = await prisma.expertiseRequest.findUnique({
            where: { id: requestId },
            include: {
                user: { select: { name: true, phone: true, email: true } },
                selectedExpert: { select: { name: true, phone: true, companyName: true } }
            }
        });

        if (!request) {
            res.status(404).json({ error: 'Request not found' });
            return;
        }

        if (role !== 'ADMIN' && request.userId !== userId && request.selectedExpertId !== userId) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const buffer = await createRequestDetailPDFBuffer(request);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename=request_${requestId}.pdf`);
        res.send(buffer);
    } catch (error) {
        console.error('getRequestDetailPDF error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Ön ekspertiz raporu teslim edildikten sonra araç sahibi detaylı ekspertiz talebi oluşturur.
 * Firma raporunda detaylı ekspertiz önerisi (not/link) varsa "acceptOffer" ile bu öneri onaylanır.
 * Talep önce PENDING (ödeme bekliyor) durumunda oluşturulur; ücret ödenip admin onayladığında firmaya düşer.
 */
export const createDetailedRequest = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const requestId = Number(req.params.id);
        const { acceptOffer, note } = req.body || {};

        if (!userId) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (isNaN(requestId)) {
            res.status(400).json({ error: 'Invalid request ID' });
            return;
        }

        const parent = await prisma.expertiseRequest.findUnique({
            where: { id: requestId },
            include: { report: { select: { id: true, detailedOfferStatus: true } } }
        });

        if (!parent) {
            res.status(404).json({ error: 'Talep bulunamadı.' });
            return;
        }
        if (parent.userId !== userId) {
            res.status(403).json({ error: 'Sadece kendi talebiniz için detaylı ekspertiz isteyebilirsiniz.' });
            return;
        }
        if (parent.requestType === 'DETAILED') {
            res.status(400).json({ error: 'Detaylı ekspertiz talebi için ayrıca detaylı talep oluşturulamaz.' });
            return;
        }
        if (parent.status !== 'COMPLETED' || !parent.report) {
            res.status(400).json({ error: 'Detaylı ekspertiz talebi ancak rapor teslim edildikten sonra oluşturulabilir.' });
            return;
        }
        if (!parent.selectedExpertId) {
            res.status(400).json({ error: 'Talep bir ekspertiz firmasına atanmamış.' });
            return;
        }

        const existing = await prisma.expertiseRequest.findFirst({
            where: { parentRequestId: parent.id, status: { notIn: ['CANCELLED'] } }
        });
        if (existing) {
            res.status(409).json({
                error: 'Bu rapor için zaten bir detaylı ekspertiz talebi oluşturulmuş.',
                request: existing
            });
            return;
        }

        const fee = await getNumberSetting('detailed_expertise_fee');
        const cleanNote = typeof note === 'string' ? note.trim() : '';

        const [detailed] = await prisma.$transaction([
            prisma.expertiseRequest.create({
                data: {
                    title: `${parent.title} — Detaylı Ekspertiz`,
                    description: cleanNote || parent.description,
                    vehicleInfo: parent.vehicleInfo,
                    vehicleUrl: parent.vehicleUrl,
                    location: parent.location,
                    plate: parent.plate,
                    chassisNumber: parent.chassisNumber,
                    userId,
                    selectedExpertId: parent.selectedExpertId,
                    requestType: 'DETAILED',
                    parentRequestId: parent.id,
                    price: fee,
                    isPaid: false,
                    status: 'PENDING'
                }
            }),
            ...(acceptOffer === true
                ? [
                    prisma.report.update({
                        where: { requestId: parent.id },
                        data: { detailedOfferStatus: 'ACCEPTED' }
                    })
                ]
                : [])
        ]);

        notifyAdmins(
            '📌 Detaylı ekspertiz talebi oluşturuldu',
            `"${parent.title}" için detaylı ekspertiz ücreti (${fee} ₺) ödemesi bekleniyor.`,
            { requestId: detailed.id, tab: 'PAYMENTS' }
        );

        res.status(201).json({
            message: 'Detaylı ekspertiz talebi oluşturuldu. Ödeme onaylandığında ekspertiz firmasına iletilecektir.',
            request: detailed
        });
    } catch (error) {
        console.error('createDetailedRequest error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/** Firmaların rapor sonunda sunduğu detaylı ekspertiz önerisini alıcı reddeder. */
export const rejectDetailedOffer = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const requestId = Number(req.params.id);

        if (!userId) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (isNaN(requestId)) {
            res.status(400).json({ error: 'Invalid request ID' });
            return;
        }

        const request = await prisma.expertiseRequest.findUnique({
            where: { id: requestId },
            include: { report: { select: { id: true } } }
        });

        if (!request) {
            res.status(404).json({ error: 'Talep bulunamadı.' });
            return;
        }
        if (request.userId !== userId) {
            res.status(403).json({ error: 'Sadece kendi talebiniz için işlem yapabilirsiniz.' });
            return;
        }
        if (!request.report) {
            res.status(400).json({ error: 'Bu talep için henüz bir rapor yok.' });
            return;
        }

        await prisma.report.update({
            where: { requestId },
            data: { detailedOfferStatus: 'REJECTED' }
        });

        notifyUser(
            request.selectedExpertId,
            'Detaylı ekspertiz önerisi reddedildi',
            `"${request.title}" için sunduğunuz detaylı ekspertiz önerisi alıcı tarafından reddedildi.`,
            { requestId }
        );

        res.status(200).json({ message: 'Detaylı ekspertiz önerisi reddedildi.' });
    } catch (error) {
        console.error('rejectDetailedOffer error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
