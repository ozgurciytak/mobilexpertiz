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
import {
    adminGetDistricts,
    adminCreateDistrict,
    adminUpdateDistrict,
    adminDeleteDistrict,
    adminGetClosedDates,
    adminAddClosedDate,
    adminDeleteClosedDate,
    adminGetInspectors,
    adminCreateInspector,
    adminUpdateInspector,
    adminDeleteInspector,
    adminGetBranches,
    adminCreateBranch,
    adminUpdateBranch,
    adminDeleteBranch
} from '../controllers/booking.controller';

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

// İlçe bazlı fiyatlandırma, yetkili ve anlaşmalı firma atama
router.get('/districts', adminGetDistricts);
router.post('/districts', adminCreateDistrict);
router.put('/districts/:id', adminUpdateDistrict);
router.delete('/districts/:id', adminDeleteDistrict);

// Acil durum kapalı muayene günleri
router.get('/closed-dates', adminGetClosedDates);
router.post('/closed-dates', adminAddClosedDate);
router.delete('/closed-dates/:id', adminDeleteClosedDate);

// Ön ekspertiz yetkilileri (Varsayılan: Burhan Fidan)
router.get('/inspectors', adminGetInspectors);
router.post('/inspectors', adminCreateInspector);
router.put('/inspectors/:id', adminUpdateInspector);
router.delete('/inspectors/:id', adminDeleteInspector);

// Anlaşmalı full ekspertiz şubeleri (Hayrını Gör & diğerleri)
router.get('/branches', adminGetBranches);
router.post('/branches', adminCreateBranch);
router.put('/branches/:id', adminUpdateBranch);
router.delete('/branches/:id', adminDeleteBranch);

export default router;
