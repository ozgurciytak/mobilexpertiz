import { Router } from 'express';
import { getPublicDeclarations } from '../controllers/declaration.controller';
import {
  getPublicDistricts,
  getPublicAvailability,
  getPublicInspectors,
  getPublicBranches,
} from '../controllers/booking.controller';

const router = Router();

router.get('/declarations', getPublicDeclarations);
router.get('/districts', getPublicDistricts);
router.get('/availability', getPublicAvailability);
router.get('/inspectors', getPublicInspectors);
router.get('/branches', getPublicBranches);

export default router;
