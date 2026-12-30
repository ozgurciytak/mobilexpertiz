import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';
import { PaymentStatus, Role } from '@prisma/client';
import { createPDFBuffer, createUserProfilePDFBuffer, createRequestDetailPDFBuffer } from '../services/pdf.service';
import { notifyAdmins, notifyUser } from '../services/notify.service';
import { SETTING_DEFAULTS } from '../utils/settings';

export const getAllRecords = async (req: Request, res: Response): Promise<void> => {
  try {
    const { q, role, status } = req.query;
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const userWhere: any = {};
    if (role) userWhere.role = role;
    if (q) {
      userWhere.OR = [
        { name: { contains: q as string, mode: 'insensitive' } },
        { email: { contains: q as string, mode: 'insensitive' } },
        { tcNo: { contains: q as string, mode: 'insensitive' } },
      ];
    }

    const users = await prisma.user.findMany({
      where: userWhere,
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        tcNo: true,
        taxOffice: true,
        taxNumber: true,
        companyName: true,
        city: true,
        role: true,
        isApproved: true,
        isBlocked: true,
        blockedAt: true,
        blockedReason: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' }
    });

    // Also fetch requests if relevant
    const requests = await prisma.expertiseRequest.findMany({
      where: q ? {
        OR: [
          { title: { contains: q as string, mode: 'insensitive' } },
          { user: { name: { contains: q as string, mode: 'insensitive' } } }
        ]
      } : {},
      include: {
        user: { select: { name: true, email: true } },
        selectedExpert: { select: { name: true, email: true } },
        report: { select: { id: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.status(200).json({ users, requests });
  } catch (error) {
    console.error('getAllRecords error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const blockUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { isBlocked, reason } = req.body;

    const user = await prisma.user.findUnique({ where: { id: Number(id) } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const updatedUser = await prisma.user.update({
      where: { id: Number(id) },
      data: {
        isBlocked,
        blockedAt: isBlocked ? new Date() : null,
        blockedReason: isBlocked ? reason : null,
      }
    });

    res.status(200).json({
      message: `User ${isBlocked ? 'blocked' : 'unblocked'} successfully`,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        isBlocked: updatedUser.isBlocked
      }
    });
  } catch (error) {
    console.error('blockUser error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteUser = async (req: Request, res: Response): Promise<void> => {
   try {
     const userId = Number(req.params.id);
     if (isNaN(userId)) {
       res.status(400).json({ error: 'Invalid user ID' });
       return;
     }

     const user = await prisma.user.findUnique({ where: { id: userId } });
     if (!user) {
       res.status(404).json({ error: 'User not found' });
       return;
     }

     // İlişkili kayıtlar transaction içinde sırayla temizlenir (foreign key hatası önlenir)
     await prisma.$transaction(async (tx) => {
       await tx.supportMessage.deleteMany({
         where: { OR: [{ senderId: userId }, { request: { userId } }] }
       });
       await tx.supportRequest.deleteMany({ where: { userId } });
       await tx.review.deleteMany({
         where: { OR: [{ userId }, { expertId: userId }] }
       });
       await tx.payment.deleteMany({ where: { userId } });
       await tx.quote.deleteMany({ where: { expertId: userId } });
       await tx.notification.deleteMany({ where: { userId } });
       await tx.expertBalance.deleteMany({ where: { expertId: userId } });

       const userRequests = await tx.expertiseRequest.findMany({
         where: { userId },
         select: { id: true }
       });
       const requestIds = userRequests.map(r => r.id);
       if (requestIds.length > 0) {
         await tx.report.deleteMany({ where: { requestId: { in: requestIds } } });
         await tx.quote.deleteMany({ where: { requestId: { in: requestIds } } });
         await tx.review.deleteMany({ where: { requestId: { in: requestIds } } });
         await tx.payment.deleteMany({ where: { requestId: { in: requestIds } } });
         await tx.expertBalance.deleteMany({ where: { requestId: { in: requestIds } } });
         await tx.expertiseRequest.deleteMany({
           where: { id: { in: requestIds }, parentRequestId: { not: null } }
         });
         await tx.expertiseRequest.deleteMany({ where: { id: { in: requestIds } } });
       }

       await tx.report.deleteMany({ where: { expertId: userId } });
       await tx.expertiseRequest.updateMany({
         where: { selectedExpertId: userId },
         data: { selectedExpertId: null, status: 'PENDING' }
       });
       await tx.user.delete({ where: { id: userId } });
     });

     res.status(200).json({ message: 'User deleted successfully' });
   } catch (error) {
     console.error('deleteUser error', error);
     res.status(500).json({ error: 'Internal server error' });
   }
};

export const renewExpertSubscription = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;

        const user = await prisma.user.findUnique({ where: { id: Number(id) } });
        if (!user || user.role !== 'EXPERT') {
            res.status(404).json({ error: 'Expert not found' });
            return;
        }

        const newEndDate = user.subscriptionEndDate && user.subscriptionEndDate > new Date()
            ? new Date(user.subscriptionEndDate.getTime() + 30 * 24 * 60 * 60 * 1000)
            : new Date(new Date().getTime() + 30 * 24 * 60 * 60 * 1000);

        const [updatedExpert] = await prisma.$transaction([
            prisma.user.update({
                where: { id: Number(id) },
                data: {
                    subscriptionActive: true,
                    subscriptionEndDate: newEndDate
                }
            }),
            prisma.payment.create({
                data: {
                    userId: Number(id),
                    amount: 0, // Manual renewal
                    status: 'APPROVED'
                }
            })
        ]);

        res.status(200).json({ 
            message: 'Expert subscription renewed for 30 days',
            expert: {
                id: updatedExpert.id,
                subscriptionActive: updatedExpert.subscriptionActive,
                subscriptionEndDate: updatedExpert.subscriptionEndDate
            }
        });
    } catch (error) {
        console.error('renewExpertSubscription error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getUserDetail = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = Number(req.params.id);
        if (isNaN(userId)) {
            res.status(400).json({ error: 'Invalid user ID' });
            return;
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                name: true,
                phone: true,
                tcNo: true,
                city: true,
                taxOffice: true,
                taxNumber: true,
                companyName: true,
                role: true,
                isApproved: true,
                isBlocked: true,
                blockedAt: true,
                blockedReason: true,
                subscriptionActive: true,
                subscriptionEndDate: true,
                createdAt: true,
                declarationAcceptedAt: true,
                declarationVersion: true
            }
        });

        if (!user) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        res.status(200).json(user);
    } catch (error) {
        console.error('getUserDetail error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const editUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { name, email, phone, tcNo, taxOffice, taxNumber, companyName, city, password, isApproved } = req.body;

        const updateData: any = {};
        if (name !== undefined) updateData.name = name;
        if (email !== undefined) updateData.email = String(email).trim().toLowerCase();
        if (phone !== undefined) updateData.phone = phone;
        if (city !== undefined) updateData.city = city;

        if (tcNo !== undefined) updateData.tcNo = tcNo || null;
        if (taxOffice !== undefined) updateData.taxOffice = taxOffice || null;
        if (taxNumber !== undefined) updateData.taxNumber = taxNumber || null;
        if (companyName !== undefined) updateData.companyName = companyName || null;
        if (isApproved !== undefined) {
            if (typeof isApproved !== 'boolean') {
                res.status(400).json({ error: 'isApproved alanı boolean olmalıdır.' });
                return;
            }
            updateData.isApproved = isApproved;
        }

        if (password) {
            if (typeof password !== 'string' || password.length < 6) {
                res.status(400).json({ error: 'Şifre en az 6 karakter olmalıdır.' });
                return;
            }
            updateData.password = await bcrypt.hash(password, 10);
        }

        const updatedUser = await prisma.user.update({
            where: { id: Number(id) },
            data: updateData,
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                tcNo: true,
                city: true,
                taxOffice: true,
                taxNumber: true,
                companyName: true,
                role: true,
                isApproved: true,
                createdAt: true,
                declarationAcceptedAt: true,
                declarationVersion: true
            }
        });

        res.status(200).json({ message: 'User updated successfully', user: updatedUser });
    } catch (error: any) {
        console.error('editUser error', error);
        if (error?.code === 'P2002') {
            res.status(409).json({ error: 'Bu e-posta veya TC Kimlik Numarası başka bir kullanıcı tarafından kullanılıyor.' });
            return;
        }
        if (error?.code === 'P2025') {
            res.status(404).json({ error: 'User not found' });
            return;
        }
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const exportRecordsPDF = async (req: Request, res: Response): Promise<void> => {
    try {
        const { q, role } = req.query;
        
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const userWhere: any = {};
        if (role) userWhere.role = role;
        if (q) {
          userWhere.OR = [
            { name: { contains: q as string, mode: 'insensitive' } },
            { email: { contains: q as string, mode: 'insensitive' } },
            { tcNo: { contains: q as string, mode: 'insensitive' } },
          ];
        }
    
        const users = await prisma.user.findMany({
          where: userWhere,
          select: { name: true, email: true, role: true, createdAt: true },
          orderBy: { createdAt: 'desc' }
        });

        const title = 'Sistem Kayitlari Raporu';
        let content = `Olusturulma Tarihi: ${new Date().toLocaleString('tr-TR')}\n\n`;
        content += 'KULLANICI LISTESI:\n';
        content += '--------------------------------------------------\n';
        
        users.forEach((u, i) => {
            content += `${i + 1}. ${u.name} (${u.email}) - Rol: ${u.role} - Kayit: ${u.createdAt.toLocaleDateString('tr-TR')}\n`;
        });

        const pdfBuffer = await createPDFBuffer(title, content);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename=records.pdf');
        res.send(pdfBuffer);
    } catch (error) {
        console.error('exportRecordsPDF error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getUserPDF = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const user = await prisma.user.findUnique({
            where: { id: Number(id) },
            select: {
                id: true,
                email: true,
                name: true,
                phone: true,
                tcNo: true,
                city: true,
                taxOffice: true,
                taxNumber: true,
                companyName: true,
                role: true,
                isApproved: true,
                subscriptionActive: true,
                subscriptionEndDate: true,
                createdAt: true,
                updatedAt: true,
                declarationAcceptedAt: true,
                declarationVersion: true
            }
        });

        if (!user) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        const buffer = await createUserProfilePDFBuffer(user);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=user_${id}.pdf`);
        res.send(buffer);
    } catch (error) {
        console.error('getUserPDF error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getRequestPDF = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const request = await prisma.expertiseRequest.findUnique({
            where: { id: Number(id) },
            include: {
                user: true,
                selectedExpert: true
            }
        });

        if (!request) {
            res.status(404).json({ error: 'Request not found' });
            return;
        }

        const buffer = await createRequestDetailPDFBuffer(request);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=request_${id}.pdf`);
        res.send(buffer);
    } catch (error) {
        console.error('getRequestPDF error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
export const searchVehicle = async (req: Request, res: Response): Promise<void> => {
    try {
        const { q } = req.query;
        if (!q) {
            res.status(200).json([]);
            return;
        }

        const query = q as string;
        const requests = await prisma.expertiseRequest.findMany({
            where: {
                OR: [
                    { plate: { contains: query, mode: 'insensitive' } },
                    { chassisNumber: { contains: query, mode: 'insensitive' } }
                ]
            },
            include: {
                user: { select: { name: true, phone: true } },
                selectedExpert: { select: { name: true, phone: true } },
                report: true
            },
            orderBy: { createdAt: 'desc' }
        });

        res.status(200).json(requests);
    } catch (error) {
        console.error('searchVehicle error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
export const getSystemSettings = async (req: Request, res: Response): Promise<void> => {
    try {
        const settings = await prisma.systemSetting.findMany();
        res.status(200).json(settings);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const updateSystemSetting = async (req: Request, res: Response): Promise<void> => {
    try {
        const { key, value } = req.body;
        const allowedKeys = [
            'subscription_fee',
            'pre_expertise_fee',
            'detailed_expertise_fee',
            'expert_payout_pre',
            'expert_payout_detailed',
            'bank_title',
            'bank_iban'
        ];
        const numericKeys = ['subscription_fee', 'pre_expertise_fee', 'detailed_expertise_fee', 'expert_payout_pre', 'expert_payout_detailed'];

        if (!allowedKeys.includes(key)) {
            res.status(400).json({ error: 'Geçersiz ayar anahtarı.' });
            return;
        }

        let cleanValue = String(value ?? '').trim();
        if (numericKeys.includes(key)) {
            const fee = Number(cleanValue);
            if (!Number.isFinite(fee) || fee <= 0) {
                res.status(400).json({ error: 'Ücret alanı geçerli bir pozitif sayı olmalıdır.' });
                return;
            }
            cleanValue = String(fee);
        }
        if (!cleanValue && key !== 'bank_title') {
            res.status(400).json({ error: 'Ayar değeri boş olamaz.' });
            return;
        }

        const setting = await prisma.systemSetting.upsert({
            where: { key },
            update: { value: cleanValue },
            create: { key, value: cleanValue }
        });
        res.status(200).json(setting);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getAdminPayments = async (req: Request, res: Response): Promise<void> => {
    try {
        const payments = await prisma.payment.findMany({
            include: {
                user: { select: { name: true, email: true } },
                request: {
                    select: {
                        id: true,
                        title: true,
                        requestType: true,
                        selectedExpert: { select: { name: true, companyName: true } }
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.status(200).json(payments);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const approvePayment = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { status } = req.body; // APPROVED or REJECTED

        if (status !== 'APPROVED' && status !== 'REJECTED') {
            res.status(400).json({ error: 'Geçersiz ödeme durumu.' });
            return;
        }

        const payment = await prisma.payment.findUnique({
            where: { id: Number(id) },
            include: {
                request: {
                    include: {
                        selectedExpert: { select: { id: true, name: true, companyName: true } }
                    }
                }
            }
        });
        if (!payment) {
            res.status(404).json({ error: 'Payment not found' });
            return;
        }

        const purpose = payment.purpose || 'SUBSCRIPTION';
        const isRequestPayment = purpose === 'PRE_EXPERTISE' || purpose === 'DETAILED_EXPERTISE';

        if (status === 'APPROVED' && payment.status === 'APPROVED') {
            res.status(200).json({ message: 'Ödeme zaten onaylanmış.' });
            return;
        }

        if (status === 'REJECTED') {
            if (payment.status === 'APPROVED') {
                res.status(400).json({ error: 'Onaylanmış bir ödeme reddedilemez.' });
                return;
            }
            await prisma.payment.update({ where: { id: Number(id) }, data: { status: 'REJECTED' } });
            if (isRequestPayment && payment.request) {
                notifyUser(
                    payment.userId,
                    '❌ Ödeme dekontunuz reddedildi',
                    `"${payment.request.title}" talebi için gönderdiğiniz ödeme bildirimi reddedildi. Lütfen dekontu kontrol edip tekrar gönderin.`,
                    { requestId: payment.request.id }
                );
            }
            res.status(200).json({ message: 'Payment status updated' });
            return;
        }

        if (isRequestPayment) {
            const request = payment.request;
            if (!request) {
                res.status(404).json({ error: 'Ödemeye bağlı talep bulunamadı.' });
                return;
            }
            if (request.status === 'CANCELLED') {
                res.status(400).json({ error: 'İptal edilmiş talep için ödeme onaylanamaz.' });
                return;
            }
            if (request.isPaid) {
                res.status(400).json({ error: 'Bu talebin ödemesi zaten daha önce onaylanmış.' });
                return;
            }
            if (payment.method === 'TRANSFER' && request.price && (payment.amount ?? 0) < request.price) {
                res.status(400).json({ error: `Ödeme tutarı (${payment.amount ?? 0} ₺) talep ücretinden (${request.price} ₺) düşük olduğu için onaylanamaz.` });
                return;
            }

            await prisma.$transaction([
                prisma.payment.update({
                    where: { id: Number(id) },
                    data: { status: 'APPROVED' }
                }),
                prisma.expertiseRequest.update({
                    where: { id: request.id },
                    data: {
                        isPaid: true,
                        paidAt: new Date(),
                        status: 'ACCEPTED'
                    }
                })
            ]);

            const firmName = request.selectedExpert?.companyName || request.selectedExpert?.name || 'Ekspertiz firması';
            const kindLabel = request.requestType === 'DETAILED' ? 'detaylı ekspertiz' : 'ön ekspertiz';

            if (request.selectedExpertId) {
                notifyUser(
                    request.selectedExpertId,
                    '💳 Ödeme onaylandı — Yeni iş atandı',
                    `"${request.title}" için ${request.price ?? 0} ₺ ${kindLabel} ödemesi onaylandı. Talep size atandı; işi inceleyip raporu hazırlayabilirsiniz.`,
                    { requestId: request.id }
                );
            }
            notifyUser(
                payment.userId,
                '✅ Ödemeniz onaylandı',
                `"${request.title}" için ödemeniz onaylandı ve talebiniz ${firmName} firmasına iletildi. Rapor hazır olduğunda bilgilendirileceksiniz.`,
                { requestId: request.id }
            );

            res.status(200).json({ message: 'Ödeme onaylandı ve talep firmaya iletildi.' });
            return;
        }

        // Uzman abonelik ödemesi
        if (payment.method === 'TRANSFER') {
            const feeSetting = await prisma.systemSetting.findUnique({ where: { key: 'subscription_fee' } });
            const requiredFee = parseFloat(feeSetting?.value || '') || SETTING_DEFAULTS.subscription_fee;
            if (!payment.amount || payment.amount < requiredFee) {
                res.status(400).json({ error: `Ödeme tutarı (${payment.amount ?? 0} ₺) güncel abonelik ücretinden (${requiredFee} ₺) düşük olduğu için onaylanamaz.` });
                return;
            }
        }

        const user = await prisma.user.findUnique({ where: { id: payment.userId } });
        if (!user || user.role !== 'EXPERT') {
            res.status(400).json({ error: 'Ödeme yalnızca uzman hesabı için onaylanabilir.' });
            return;
        }

        const newEndDate = user.subscriptionEndDate && user.subscriptionEndDate > new Date()
            ? new Date(user.subscriptionEndDate.getTime() + 30 * 24 * 60 * 60 * 1000)
            : new Date(new Date().getTime() + 30 * 24 * 60 * 60 * 1000);

        await prisma.$transaction([
            prisma.payment.update({
                where: { id: Number(id) },
                data: { status: 'APPROVED' }
            }),
            prisma.user.update({
                where: { id: payment.userId },
                data: {
                    subscriptionActive: true,
                    subscriptionEndDate: newEndDate
                }
            })
        ]);

        notifyUser(
            payment.userId,
            '✅ Aboneliğiniz aktifleştirildi',
            `Ödemeniz onaylandı. Aboneliğiniz ${newEndDate.toLocaleDateString('tr-TR')} tarihine kadar geçerlidir.`,
            {}
        );

        res.status(200).json({ message: 'Payment status updated' });
    } catch (error) {
        console.error('approvePayment error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getBalances = async (req: Request, res: Response): Promise<void> => {
    try {
        const { status } = req.query;
        const where: any = {};
        if (status === 'PENDING' || status === 'PAID') {
            where.status = status;
        }

        const balances = await prisma.expertBalance.findMany({
            where,
            include: {
                expert: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                        companyName: true,
                        city: true,
                        taxOffice: true,
                        taxNumber: true
                    }
                },
                request: {
                    select: {
                        id: true,
                        title: true,
                        plate: true,
                        requestType: true,
                        status: true,
                        price: true,
                        report: {
                            select: {
                                buyerApprovedAt: true,
                                buyerRejectedAt: true,
                                authorizedName: true
                            }
                        }
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        res.status(200).json(balances);
    } catch (error) {
        console.error('getBalances error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const payBalance = async (req: Request, res: Response): Promise<void> => {
    try {
        const balanceId = Number(req.params.id);
        if (isNaN(balanceId)) {
            res.status(400).json({ error: 'Geçersiz bakiye kaydı.' });
            return;
        }
        const { amount, note } = req.body || {};

        const balance = await prisma.expertBalance.findUnique({
            where: { id: balanceId },
            include: {
                request: { select: { id: true, title: true } },
                expert: { select: { id: true, name: true, companyName: true } }
            }
        });

        if (!balance) {
            res.status(404).json({ error: 'Bakiye kaydı bulunamadı.' });
            return;
        }
        if (balance.status === 'PAID') {
            res.status(400).json({ error: 'Bu bakiye zaten ödenmiş olarak işaretlenmiş.' });
            return;
        }

        let paidAmount = balance.amount;
        if (amount !== undefined && amount !== null && String(amount).trim() !== '') {
            const parsed = Number(amount);
            if (!Number.isFinite(parsed) || parsed <= 0) {
                res.status(400).json({ error: 'Ödenen tutar geçerli bir pozitif sayı olmalıdır.' });
                return;
            }
            paidAmount = parsed;
        }

        const updated = await prisma.expertBalance.update({
            where: { id: balanceId },
            data: {
                status: 'PAID',
                paidAt: new Date(),
                paidAmount,
                paymentNote: typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null
            }
        });

        const firmName = balance.expert.companyName || balance.expert.name || 'Ekspertiz firması';
        notifyUser(
            balance.expertId,
            '💰 Bakiye ödemeniz yapıldı',
            `"${balance.request.title}" işi için ${paidAmount} ₺ tutarındaki bakiyeniz ${firmName} hesabına havale edildi.`,
            { requestId: balance.request.id }
        );
        notifyAdmins(
            '💰 Eksper bakiyesi ödendi',
            `${firmName} — "${balance.request.title}" için ${paidAmount} ₺ bakiye ödendi olarak işaretlendi.`,
            { requestId: balance.request.id, tab: 'BALANCES' }
        );

        res.status(200).json({ message: 'Bakiye ödendi olarak işaretlendi.', balance: updated });
    } catch (error) {
        console.error('payBalance error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
