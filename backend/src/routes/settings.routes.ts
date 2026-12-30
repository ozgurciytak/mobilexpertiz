import { Router } from 'express';
import { getPublicDeclarations } from '../controllers/declaration.controller';

const router = Router();

router.get('/declarations', getPublicDeclarations);

export default router;
