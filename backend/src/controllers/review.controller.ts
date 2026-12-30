import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { notifyAdmins, notifyUser } from '../services/notify.service';

/**
 * Araç sahibi, tamamlanan ekspertiz işi için firmaya 1-5 arası yıldız puanı verir.
 * Her talep için yalnızca bir değerlendirme yapılabilir.
 */
export const createReview = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = req.user?.userId;
        const { requestId, rating, comment } = req.body;

        if (!requestId || rating === undefined || rating === null || rating === '') {
             res.status(400).json({ error: 'Talep ve puan (1-5) zorunludur.' });
             return;
        }

        const numericRating = Number(rating);
        if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
             res.status(400).json({ error: 'Puan 1 ile 5 arasında tam sayı olmalıdır.' });
             return;
        }

        const request = await prisma.expertiseRequest.findUnique({
             where: { id: Number(requestId) },
             include: { selectedExpert: { select: { id: true, name: true, companyName: true } } }
        });

        if (!request || request.userId !== userId) {
             res.status(403).json({ error: 'Sadece kendi taleplerinizi değerlendirebilirsiniz.' });
             return;
        }

        if (request.status !== 'COMPLETED') {
             res.status(400).json({ error: 'Yalnızca raporu tamamlanmış talepler değerlendirilebilir.' });
             return;
        }
        
        if (!request.selectedExpertId || !request.selectedExpert) {
             res.status(400).json({ error: 'Bu talep için atanmış bir ekspertiz firması yok.' });
             return;
        }

        const existingReview = await prisma.review.findUnique({
             where: { requestId: Number(requestId) }
        });

        if (existingReview) {
             res.status(400).json({ error: 'Bu talep için zaten bir değerlendirme yaptınız.' });
             return;
        }

        const cleanComment = typeof comment === 'string' && comment.trim() ? comment.trim().slice(0, 500) : null;

        const review = await prisma.review.create({
             data: {
                 requestId: Number(requestId),
                 expertId: request.selectedExpertId,
                 userId: userId as number,
                 rating: numericRating,
                 comment: cleanComment
             }
        });

        const firmName = request.selectedExpert.companyName || request.selectedExpert.name || 'Ekspertiz firması';
        const stars = '★'.repeat(numericRating) + '☆'.repeat(5 - numericRating);
        const buyer = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

        notifyUser(
            request.selectedExpertId,
            '⭐ Yeni değerlendirme aldınız',
            `"${request.title}" işiniz için araç sahibi sizi ${numericRating}/5 yıldızla değerlendirdi. ${stars}`,
            { requestId: request.id }
        );
        notifyAdmins(
            '⭐ Yeni firma değerlendirmesi',
            `${buyer?.name || 'Araç sahibi'}, ${firmName} firmasını ${numericRating}/5 yıldızla değerlendirdi.`,
            { requestId: request.id, tab: 'EXPERTS' }
        );

        res.status(201).json({ message: 'Değerlendirmeniz için teşekkürler.', review });
    } catch (error) {
        console.error('createReview error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

/** Bir uzmana yapılan değerlendirmeler (puan, yorum, iş başlığı) */
export const getExpertReviews = async (req: Request, res: Response): Promise<void> => {
    try {
        const { expertId } = req.params;
        const expertIdNum = Number(expertId);
        if (isNaN(expertIdNum)) {
            res.status(400).json({ error: 'Invalid expertId' });
            return;
        }

        const reviews = await prisma.review.findMany({
            where: { expertId: expertIdNum },
            include: {
                user: { select: { id: true, name: true } },
                request: { select: { id: true, title: true, requestType: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        res.status(200).json(reviews);
    } catch (error) {
        console.error('getExpertReviews error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
