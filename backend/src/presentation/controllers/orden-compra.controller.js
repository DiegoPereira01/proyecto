import { ordenCompraService } from '../../business/services/orden-compra.service.js';
import { ordenCompraValidator } from '../../business/validators/orden-compra.validator.js';
import { AppError } from '../../shared/errors/app-error.js';
import { anotarErrorAuditoria } from '../../shared/utils/auditoria-error.js';
import { ejecutarConAuditoria } from '../../shared/utils/auditoria-http.js';

const validado = result => {
    if (!result.success) throw anotarErrorAuditoria(
        new AppError('Datos inválidos', 400, result.error.issues),
        { tipoEvento: 'VALIDACION_RECHAZADA', causa: 'ENTRADA_INVALIDA' }
    );
    return result.data;
};

export class ordenCompraController {
    static async sugerencias(req, res, next) {
        try {
            const { idProveedorLaboratorio } = validado(
                ordenCompraValidator.validateProveedor(req.params));
            validado(ordenCompraValidator.validateEmpty(req.query));
            const sugerencias = await ordenCompraService.getSugerencias(idProveedorLaboratorio);
            return res.status(200).json({ data: sugerencias });
        } catch (error) { next(error); }
    }

    static async crear(req, res, next) {
        try {
            validado(ordenCompraValidator.validateEmpty(req.query));
            const data = validado(ordenCompraValidator.validateCreate(req.body));
            const orden = await ejecutarConAuditoria(req, auditoria =>
                ordenCompraService.crearOrden(data, req.usuario.idUsuario, auditoria));
            return res.status(201).json({ message: 'Borrador de orden creado', data: orden });
        } catch (error) { next(error); }
    }

    static async actualizarBorrador(req, res, next) {
        try {
            const { idOrdenCompra } = validado(ordenCompraValidator.validateId(req.params));
            validado(ordenCompraValidator.validateEmpty(req.query));
            const data = validado(ordenCompraValidator.validateUpdate(req.body));
            const orden = await ejecutarConAuditoria(req, auditoria =>
                ordenCompraService.actualizarBorrador(idOrdenCompra, data, req.usuario.idUsuario, auditoria));
            return res.status(200).json({ message: 'Borrador de orden actualizado', data: orden });
        } catch (error) { next(error); }
    }

    static async aprobar(req, res, next) {
        try {
            const { idOrdenCompra } = validado(ordenCompraValidator.validateId(req.params));
            validado(ordenCompraValidator.validateEmpty(req.query));
            validado(ordenCompraValidator.validateEmpty(req.body ?? {}));
            const orden = await ejecutarConAuditoria(req, auditoria =>
                ordenCompraService.aprobarOrden(idOrdenCompra, auditoria));
            return res.status(200).json({ message: 'Orden aprobada', data: orden });
        } catch (error) { next(error); }
    }

    static async cerrar(req, res, next) {
        try {
            const { idOrdenCompra } = validado(ordenCompraValidator.validateId(req.params));
            validado(ordenCompraValidator.validateEmpty(req.query));
            const { motivo } = validado(ordenCompraValidator.validateMotivo(req.body));
            const orden = await ejecutarConAuditoria(req, auditoria =>
                ordenCompraService.cerrarOrden(idOrdenCompra, motivo, auditoria));
            return res.status(200).json({ message: 'Orden cerrada', data: orden });
        } catch (error) { next(error); }
    }

    static async anular(req, res, next) {
        try {
            const { idOrdenCompra } = validado(ordenCompraValidator.validateId(req.params));
            validado(ordenCompraValidator.validateEmpty(req.query));
            const { motivo } = validado(ordenCompraValidator.validateMotivo(req.body));
            const orden = await ejecutarConAuditoria(req, auditoria =>
                ordenCompraService.anularOrden(idOrdenCompra, motivo, auditoria));
            return res.status(200).json({ message: 'Orden anulada', data: orden });
        } catch (error) { next(error); }
    }

    static async listar(req, res, next) {
        try {
            validado(ordenCompraValidator.validateEmpty(req.query));
            const ordenes = await ordenCompraService.getOrdenes();
            return res.status(200).json({ data: ordenes });
        } catch (error) { next(error); }
    }

    static async obtener(req, res, next) {
        try {
            const { idOrdenCompra } = validado(ordenCompraValidator.validateId(req.params));
            validado(ordenCompraValidator.validateEmpty(req.query));
            const orden = await ordenCompraService.getOrdenById(idOrdenCompra);
            return res.status(200).json({ data: orden });
        } catch (error) { next(error); }
    }
}
