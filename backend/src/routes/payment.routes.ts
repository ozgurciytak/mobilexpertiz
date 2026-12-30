import { Router } from 'express';
import { getExpertSubscriptionStatus, initiatePayment, getMyPayments, getPublicPaymentSettings, initiateRequestPayment } from '../controllers/payment.controller';
import { authenticate, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

// Araç sahibi ödemeleri (ön / detaylı ekspertiz)
router.get('/fees', getPublicPaymentSettings);
router.post('/request', authorizeRole(['USER']), initiateRequestPayment);

// Uzman abonelik ödemeleri
router.get('/status', authorizeRole(['EXPERT']), getExpertSubscriptionStatus);
router.post('/initiate', authorizeRole(['EXPERT']), initiatePayment);
router.get('/my-payments', authorizeRole(['EXPERT']), getMyPayments);

export default router;
