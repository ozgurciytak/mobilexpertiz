import { Router } from 'express';
import { getMyNotifications, markAllNotificationsRead } from '../controllers/notification.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);
router.get('/', getMyNotifications);
router.put('/read-all', markAllNotificationsRead);

export default router;
