import { Router } from 'express';
import { register, login, forgotPassword, resetPassword, getFileToken } from '../controllers/auth.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/file-token', authenticate, getFileToken);

export default router;
