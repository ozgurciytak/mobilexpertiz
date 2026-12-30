import { Router } from 'express';
import { 
    getAllRecords, 
    getUserDetail,
    blockUser, 
    deleteUser, 
    editUser, 
    exportRecordsPDF, 
    getUserPDF, 
    getRequestPDF, 
    renewExpertSubscription, 
    searchVehicle,
    getSystemSettings,
    updateSystemSetting,
    getAdminPayments,
    approvePayment,
    getBalances,
    payBalance
} from '../controllers/admin.controller';
import { authenticate, authorizeRole } from '../middlewares/auth.middleware';
import { getPublicDeclarations, updateDeclarations } from '../controllers/declaration.controller';

const router = Router();

router.use(authenticate);
router.use(authorizeRole(['ADMIN']));

router.get('/records', getAllRecords);
router.get('/records/export', exportRecordsPDF);
router.get('/vehicles/search', searchVehicle);
router.get('/users/:id', getUserDetail);
router.put('/users/:id/block', blockUser);
router.put('/users/:id/edit', editUser);
router.delete('/users/:id', deleteUser);
router.put('/experts/:id/renew', renewExpertSubscription);

router.get('/users/:id/pdf', getUserPDF);
router.get('/requests/:id/pdf', getRequestPDF);

// Financial & System Settings
router.get('/settings', getSystemSettings);
router.put('/settings', updateSystemSetting);
router.get('/declarations', getPublicDeclarations);
router.put('/declarations', updateDeclarations);
router.get('/payments', getAdminPayments);
router.put('/payments/:id/approve', approvePayment);

// Eksper bakiyeleri (Bakiye Bekleyenler / Bakiyesi Ödenenler)
router.get('/balances', getBalances);
router.put('/balances/:id/pay', payBalance);

export default router;
