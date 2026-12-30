import { Router } from 'express';
import { createRequest, getMyRequests, getAvailableRequests, getAllRequestsAdmin, getRequestDetail, redirectRequest, cancelRequest, getRequestDetailPDF, createDetailedRequest, rejectDetailedOffer } from '../controllers/request.controller';
import { authenticate, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

// User routes
router.post('/', authenticate, authorizeRole(['USER']), createRequest);
// List routes (Specific first)
router.get('/my', authenticate, getMyRequests);
router.get('/pool', authenticate, authorizeRole(['EXPERT']), getAvailableRequests);
router.get('/', authenticate, authorizeRole(['ADMIN']), getAllRequestsAdmin);

// Detail routes (Parametric second)
router.get('/:id/pdf', authenticate, getRequestDetailPDF);
router.get('/:id', authenticate, getRequestDetail);
router.put('/:id/cancel', authenticate, authorizeRole(['USER']), cancelRequest);
router.put('/:id/redirect', authenticate, authorizeRole(['EXPERT', 'ADMIN']), redirectRequest);
// Detaylı ekspertiz: rapor sonrası araç sahibi talep oluşturur / firma önerisini reddeder
router.post('/:id/detailed', authenticate, authorizeRole(['USER']), createDetailedRequest);
router.put('/:id/detailed-offer/reject', authenticate, authorizeRole(['USER']), rejectDetailedOffer);

export default router;
