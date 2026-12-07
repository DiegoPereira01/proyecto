import { Router } from 'express';
import { ordenCompraController } from '../controllers/orden-compra.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../../shared/constants/roles.js';

export const ordenCompraRouter = Router();
ordenCompraRouter.use(authMiddleware);

ordenCompraRouter.get('/sugerencias/:idProveedorLaboratorio',
    requireRole(ROLES.ADMINISTRADOR, ROLES.REGENTE), ordenCompraController.sugerencias);
ordenCompraRouter.get('/', requireRole(ROLES.ADMINISTRADOR, ROLES.REGENTE), ordenCompraController.listar);
ordenCompraRouter.get('/:idOrdenCompra', requireRole(ROLES.ADMINISTRADOR, ROLES.REGENTE), ordenCompraController.obtener);
ordenCompraRouter.post('/', requireRole(ROLES.REGENTE), ordenCompraController.crear);
ordenCompraRouter.patch('/:idOrdenCompra', requireRole(ROLES.REGENTE), ordenCompraController.actualizarBorrador);
ordenCompraRouter.post('/:idOrdenCompra/aprobar', requireRole(ROLES.ADMINISTRADOR), ordenCompraController.aprobar);
ordenCompraRouter.post('/:idOrdenCompra/cerrar', requireRole(ROLES.ADMINISTRADOR), ordenCompraController.cerrar);
ordenCompraRouter.post('/:idOrdenCompra/anular', requireRole(ROLES.ADMINISTRADOR), ordenCompraController.anular);
