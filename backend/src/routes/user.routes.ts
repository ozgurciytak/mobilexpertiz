import { Router } from 'express';
import { getProfile, updateProfile, deleteProfile, savePushToken, getAllUsers, approveExpert, updateSubscription, listApprovedExperts } from '../controllers/user.controller';
import { authenticate, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

// Common: get profile & push token
router.get('/profile', authenticate, getProfile);
router.put('/profile', authenticate, updateProfile);
router.delete('/profile', authenticate, deleteProfile);
router.post('/push-token', authenticate, savePushToken);

// Onaylı ekspertiz firmaları (bölgeye göre filtre; araç sahipleri firma seçimi için kullanır)
router.get('/experts', authenticate, listApprovedExperts);

// Admin routes
router.get('/', authenticate, authorizeRole(['ADMIN']), getAllUsers);
router.put('/:id/approve', authenticate, authorizeRole(['ADMIN']), approveExpert);
router.put('/:id/subscription', authenticate, authorizeRole(['ADMIN']), updateSubscription);

export default router;
