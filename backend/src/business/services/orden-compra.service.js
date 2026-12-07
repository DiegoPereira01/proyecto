import db from '../../data/models/index.js';
import { medicamentoRepository } from '../../data/repositories/medicamento.repository.js';
import { ordenCompraRepository } from '../../data/repositories/orden-compra.repository.js';
import { AppError } from '../../shared/errors/app-error.js';
import { bitacoraAuditoriaService } from './bitacora-auditoria.service.js';
import { anotarErrorAuditoria } from '../../shared/utils/auditoria-error.js';
import { referenciasAuditoriaAcotadas } from '../../shared/utils/auditoria-catalogo.js';
import { obtenerFechaOperacion } from '../../shared/utils/fecha-operacion.js';
import { calcularVencimiento } from '../../shared/utils/vencimiento.js';

const MAXIMO_INT = 2147483647n;
const toPlain = registro => registro?.get ? registro.get({ plain: true }) : registro;
const errorOrden = (mensaje, status = 409, causa = 'CONFLICTO') =>
    anotarErrorAuditoria(new AppError(mensaje, status), { causa });
const getCodigoError = error => error.parent?.code || error.original?.code;
const manejarContencion = error => {
    if (getCodigoError(error) === 'ER_LOCK_DEADLOCK' || getCodigoError(error) === 'ER_LOCK_WAIT_TIMEOUT') {
        throw errorOrden('La orden de compra no pudo actualizarse por contención temporal. Consulte su estado y reintente');
    }
    throw error;
};

const normalizarRecibidas = filas => new Map(filas.map(fila => {
    const cantidad = BigInt(String(fila.cantidad_recibida));
    if (cantidad < 0n || cantidad > MAXIMO_INT) throw errorOrden('Las cantidades recibidas de la orden son inconsistentes');
    return [fila.id_detalle_orden_compra, cantidad];
}));

const snapshotOrden = (orden, detalles, cantidadPendiente = orden.cantidadPendienteTotal ?? 0) => ({
    estado: orden.estado,
    idProveedorLaboratorio: orden.id_proveedor_laboratorio ?? orden.idProveedorLaboratorio,
    cantidadDetalles: detalles.length,
    cantidadPendiente: String(cantidadPendiente)
});

const toPublicUsuario = usuario => usuario ? {
    idUsuario: usuario.id_usuario, nombreUsuario: usuario.nombre_usuario
} : null;

const stockVendible = (medicamento, fechaComercial) => {
    if (!medicamento.estado) return 0;
    return (medicamento.existencias || []).reduce((total, registro) => {
        const existencia = toPlain(registro);
        const vencimiento = calcularVencimiento(existencia.fecha_vencimiento,
            existencia.precision_vencimiento, fechaComercial);
        return total + (vencimiento.vencida ? 0 : existencia.cantidad_fisica);
    }, 0);
};

const cantidadesPorDetalle = (detalles, filasRecibidas) => {
    const recibidas = normalizarRecibidas(filasRecibidas);
    return detalles.map(detalle => {
        const pedida = BigInt(detalle.cantidad_pedida);
        const recibida = recibidas.get(detalle.id_detalle_orden_compra) ?? 0n;
        if (recibida > pedida) throw errorOrden('Una línea de la orden supera la cantidad pedida');
        return {
            detalle, recibida, pendiente: pedida - recibida
        };
    });
};

const toPublicOrden = (registro, cantidades, fechaComercial) => {
    const orden = toPlain(registro);
    const porId = new Map(cantidades.map(item => [item.detalle.id_detalle_orden_compra, item]));
    const detallesOrden = (orden.detallesOrden || []).map(registroDetalle => {
        const detalle = toPlain(registroDetalle);
        const medicamento = toPlain(detalle.medicamento);
        const cantidad = porId.get(detalle.id_detalle_orden_compra);
        const vendible = stockVendible(medicamento, fechaComercial);
        return {
            idDetalleOrdenCompra: detalle.id_detalle_orden_compra,
            idMedicamento: detalle.id_medicamento,
            cantidadPedida: detalle.cantidad_pedida,
            cantidadRecibida: Number(cantidad?.recibida ?? 0n),
            cantidadPendiente: Number(cantidad?.pendiente ?? BigInt(detalle.cantidad_pedida)),
            cantidadSugerida: Math.max(0, medicamento.stock_minimo - vendible),
            stockVendible: vendible,
            medicamento: {
                idMedicamento: medicamento.id_medicamento,
                codigoMedicamento: medicamento.codigo_medicamento,
                nombreComercial: medicamento.nombre_comercial,
                formaFarmaceutica: medicamento.forma_farmaceutica,
                presentacion: medicamento.presentacion,
                unidadInventario: medicamento.unidad_inventario,
                stockMinimo: medicamento.stock_minimo,
                estado: Boolean(medicamento.estado)
            }
        };
    });

    return {
        idOrdenCompra: orden.id_orden_compra,
        idProveedorLaboratorio: orden.id_proveedor_laboratorio,
        idUsuarioCreador: orden.id_usuario_creador,
        estado: orden.estado,
        fechaCreacion: orden.fecha_creacion,
        fechaAprobacion: orden.fecha_aprobacion,
        fechaCierre: orden.fecha_cierre,
        fechaAnulacion: orden.fecha_anulacion,
        motivoCierre: orden.motivo_cierre,
        motivoAnulacion: orden.motivo_anulacion,
        proveedorLaboratorio: orden.proveedorLaboratorio ? {
            idProveedorLaboratorio: orden.proveedorLaboratorio.id_proveedor_laboratorio,
            nombre: orden.proveedorLaboratorio.nombre,
            estado: Boolean(orden.proveedorLaboratorio.estado)
        } : null,
        usuarioCreador: toPublicUsuario(orden.usuarioCreador),
        comprasVinculadas: (orden.comprasVinculadas || []).map(compra => ({
            idCompra: compra.id_compra,
            estadoOperacion: compra.estado_operacion,
            fechaCompra: compra.fecha_compra
        })),
        detalles: detallesOrden,
        cantidadPendienteTotal: detallesOrden.reduce((total, detalle) => total + detalle.cantidadPendiente, 0)
    };
};

const validarUsuario = idUsuario => {
    if (!Number.isInteger(idUsuario) || idUsuario <= 0 || idUsuario > Number(MAXIMO_INT)) {
        throw new AppError('No autenticado', 401);
    }
};

export class ordenCompraService {
    static async getSugerencias(idProveedorLaboratorio) {
        const proveedor = await medicamentoRepository.findProveedorById({ idProveedorLaboratorio });
        if (!proveedor) throw errorOrden('Proveedor o laboratorio no encontrado', 404, 'NO_ENCONTRADO');
        if (!toPlain(proveedor).estado) throw errorOrden('El proveedor o laboratorio está inactivo', 422, 'CONFLICTO');
        const fechaComercial = obtenerFechaOperacion().fechaComercial;
        const medicamentos = await ordenCompraRepository.findMedicamentosParaSugerencias({ idProveedorLaboratorio });
        return medicamentos.map(registro => {
            const medicamento = toPlain(registro);
            const vendible = stockVendible(medicamento, fechaComercial);
            return {
                idMedicamento: medicamento.id_medicamento,
                codigoMedicamento: medicamento.codigo_medicamento,
                nombreComercial: medicamento.nombre_comercial,
                formaFarmaceutica: medicamento.forma_farmaceutica,
                presentacion: medicamento.presentacion,
                unidadInventario: medicamento.unidad_inventario,
                stockMinimo: medicamento.stock_minimo,
                stockVendible: vendible,
                cantidadSugerida: Math.max(0, medicamento.stock_minimo - vendible)
            };
        });
    }

    static async crearOrden(data, idUsuario, auditoria) {
        validarUsuario(idUsuario);
        return bitacoraAuditoriaService.ejecutarCambio('ORDEN_COMPRA_CREAR', auditoria, undefined,
            seguimiento => this.#crearOrden(data, idUsuario, seguimiento));
    }

    static async #crearOrden(data, idUsuario, seguimiento) {
        try {
            return await db.sequelize.transaction(async transaction => {
                seguimiento.transaction = transaction;
                await this.#validarCatalogo(data, transaction);
                const { fechaHoraComercial } = obtenerFechaOperacion();
                const orden = await ordenCompraRepository.create({ transaction, data: {
                    id_proveedor_laboratorio: data.idProveedorLaboratorio,
                    id_usuario_creador: idUsuario, estado: 'BORRADOR', fecha_creacion: fechaHoraComercial,
                    fecha_aprobacion: null, fecha_cierre: null, fecha_anulacion: null,
                    motivo_cierre: null, motivo_anulacion: null
                } });
                for (const detalle of data.detalles) {
                    await ordenCompraRepository.createDetalle({ transaction, data: {
                        id_orden_compra: orden.id_orden_compra,
                        id_medicamento: detalle.idMedicamento,
                        cantidad_pedida: detalle.cantidadPedida
                    } });
                }
                const resultado = await this.getOrdenById(orden.id_orden_compra, transaction);
                await bitacoraAuditoriaService.registrarCambio(seguimiento, {
                    registro: { tipo: 'ORDEN_COMPRA', id: resultado.idOrdenCompra },
                    despues: snapshotOrden(toPlain(orden), resultado.detalles),
                    referencias: referenciasAuditoriaAcotadas([
                        ...resultado.detalles.map(detalle => ({
                            tipo: 'DETALLE_ORDEN_COMPRA', id: detalle.idDetalleOrdenCompra
                        }))
                    ]).referencias,
                    metadatos: { cantidadDetalles: resultado.detalles.length }
                }, transaction);
                return resultado;
            });
        } catch (error) {
            manejarContencion(error);
        }
    }

    static async actualizarBorrador(idOrdenCompra, data, idUsuario, auditoria) {
        validarUsuario(idUsuario);
        return bitacoraAuditoriaService.ejecutarCambio('ORDEN_COMPRA_MODIFICAR', auditoria,
            { tipo: 'ORDEN_COMPRA', id: idOrdenCompra },
            seguimiento => this.#actualizarBorrador(idOrdenCompra, data, seguimiento));
    }

    static async #actualizarBorrador(idOrdenCompra, data, seguimiento) {
        try {
            return await db.sequelize.transaction(async transaction => {
                seguimiento.transaction = transaction;
                const orden = toPlain(await ordenCompraRepository.findForUpdate({ idOrdenCompra, transaction }));
                if (!orden) throw errorOrden('Orden de compra no encontrada', 404, 'NO_ENCONTRADO');
                if (orden.estado !== 'BORRADOR') throw errorOrden('Solo se puede modificar una orden en borrador');
                const anterior = await this.getOrdenById(idOrdenCompra, transaction);
                await this.#validarCatalogo(data, transaction);
                await ordenCompraRepository.update({ idOrdenCompra, estadoAnterior: 'BORRADOR',
                    data: { id_proveedor_laboratorio: data.idProveedorLaboratorio }, transaction });
                await ordenCompraRepository.deleteDetalles({ idOrdenCompra, transaction });
                for (const detalle of data.detalles) {
                    await ordenCompraRepository.createDetalle({ transaction, data: {
                        id_orden_compra: idOrdenCompra, id_medicamento: detalle.idMedicamento,
                        cantidad_pedida: detalle.cantidadPedida
                    } });
                }
                const resultado = await this.getOrdenById(idOrdenCompra, transaction);
                await bitacoraAuditoriaService.registrarCambio(seguimiento, {
                    registro: { tipo: 'ORDEN_COMPRA', id: idOrdenCompra },
                    antes: snapshotOrden(anterior, anterior.detalles),
                    despues: snapshotOrden(resultado, resultado.detalles),
                    referencias: referenciasAuditoriaAcotadas([
                        ...anterior.detalles.map(detalle => ({
                            tipo: 'DETALLE_ORDEN_COMPRA', id: detalle.idDetalleOrdenCompra
                        })),
                        ...resultado.detalles.map(detalle => ({
                            tipo: 'DETALLE_ORDEN_COMPRA', id: detalle.idDetalleOrdenCompra
                        }))
                    ]).referencias,
                    metadatos: { cantidadDetalles: resultado.detalles.length }
                }, transaction);
                return resultado;
            });
        } catch (error) {
            manejarContencion(error);
        }
    }

    static async aprobarOrden(idOrdenCompra, auditoria) {
        return bitacoraAuditoriaService.ejecutarCambio('ORDEN_COMPRA_APROBAR', auditoria,
            { tipo: 'ORDEN_COMPRA', id: idOrdenCompra },
            seguimiento => this.#cambiarEstado(idOrdenCompra, 'APROBAR', null, seguimiento));
    }

    static async cerrarOrden(idOrdenCompra, motivo, auditoria) {
        return bitacoraAuditoriaService.ejecutarCambio('ORDEN_COMPRA_CERRAR', auditoria,
            { tipo: 'ORDEN_COMPRA', id: idOrdenCompra },
            seguimiento => this.#cambiarEstado(idOrdenCompra, 'CERRAR', motivo, seguimiento));
    }

    static async anularOrden(idOrdenCompra, motivo, auditoria) {
        return bitacoraAuditoriaService.ejecutarCambio('ORDEN_COMPRA_ANULAR', auditoria,
            { tipo: 'ORDEN_COMPRA', id: idOrdenCompra },
            seguimiento => this.#cambiarEstado(idOrdenCompra, 'ANULAR', motivo, seguimiento));
    }

    static async #cambiarEstado(idOrdenCompra, accion, motivo, seguimiento) {
        try {
            return await db.sequelize.transaction(async transaction => {
                seguimiento.transaction = transaction;
                const fila = await ordenCompraRepository.findForUpdate({ idOrdenCompra, transaction });
                if (!fila) throw errorOrden('Orden de compra no encontrada', 404, 'NO_ENCONTRADO');
                const orden = toPlain(fila);
                const anterior = await this.getOrdenById(idOrdenCompra, transaction);
                const fechaHora = obtenerFechaOperacion().fechaHoraComercial;
                const estadoAnterior = orden.estado;
                let cambios;

                if (accion === 'APROBAR') {
                    if (orden.estado !== 'BORRADOR') throw errorOrden('Solo se puede aprobar una orden en borrador');
                    if (!anterior.detalles.length) throw errorOrden('La orden debe contener al menos un medicamento');
                    await this.#validarCatalogo({
                        idProveedorLaboratorio: orden.id_proveedor_laboratorio,
                        detalles: anterior.detalles.map(detalle => ({
                            idMedicamento: detalle.idMedicamento, cantidadPedida: detalle.cantidadPedida
                        }))
                    }, transaction);
                    cambios = {
                        estado: 'APROBADA',
                        fecha_aprobacion: db.sequelize.fn('STR_TO_DATE', fechaHora, '%Y-%m-%d %H:%i:%s')
                    };
                } else if (accion === 'CERRAR') {
                    if (orden.estado !== 'APROBADA') throw errorOrden('Solo se puede cerrar una orden aprobada');
                    if (anterior.cantidadPendienteTotal === 0) {
                        throw errorOrden('La orden completa se cierra automáticamente al recibirla');
                    }
                    cambios = {
                        estado: 'CERRADA', fecha_cierre: db.sequelize.fn('STR_TO_DATE', fechaHora, '%Y-%m-%d %H:%i:%s'),
                        motivo_cierre: motivo
                    };
                } else {
                    if (!['BORRADOR', 'APROBADA', 'CERRADA'].includes(orden.estado)) {
                        throw errorOrden('La orden ya está anulada');
                    }
                    if (await ordenCompraRepository.countComprasVigentes({ idOrdenCompra, transaction })) {
                        throw errorOrden('No se puede anular una orden con compras vinculadas vigentes');
                    }
                    cambios = {
                        estado: 'ANULADA', fecha_anulacion: db.sequelize.fn('STR_TO_DATE', fechaHora, '%Y-%m-%d %H:%i:%s'),
                        motivo_anulacion: motivo
                    };
                }

                const [actualizadas] = await ordenCompraRepository.update({
                    idOrdenCompra, estadoAnterior, data: cambios, transaction
                });
                if (actualizadas !== 1) throw errorOrden('El estado de la orden cambió durante la operación');
                const resultado = await this.getOrdenById(idOrdenCompra, transaction);
                await bitacoraAuditoriaService.registrarCambio(seguimiento, {
                    registro: { tipo: 'ORDEN_COMPRA', id: idOrdenCompra },
                    antes: snapshotOrden(anterior, anterior.detalles),
                    despues: snapshotOrden(resultado, resultado.detalles),
                    referencias: referenciasAuditoriaAcotadas(resultado.detalles.map(detalle => ({
                        tipo: 'DETALLE_ORDEN_COMPRA', id: detalle.idDetalleOrdenCompra
                    }))).referencias,
                    metadatos: { cantidadDetalles: resultado.detalles.length }
                }, transaction);
                return resultado;
            });
        } catch (error) {
            manejarContencion(error);
        }
    }

    static async #validarCatalogo(data, transaction) {
        const ids = [...new Set(data.detalles.map(detalle => detalle.idMedicamento))].sort((a, b) => a - b);
        const medicamentos = new Map();
        for (const idMedicamento of ids) {
            const registro = await medicamentoRepository.findById({ idMedicamento, transaction, lock: true });
            if (!registro) throw errorOrden('Medicamento no encontrado', 404, 'NO_ENCONTRADO');
            const medicamento = toPlain(registro);
            if (!medicamento.estado) throw errorOrden('El medicamento está inactivo', 422, 'CONFLICTO');
            if (medicamento.id_proveedor_laboratorio !== data.idProveedorLaboratorio) {
                throw errorOrden('Todos los medicamentos deben pertenecer al proveedor de la orden', 409, 'CONFLICTO');
            }
            medicamentos.set(idMedicamento, medicamento);
        }
        const proveedor = await medicamentoRepository.findProveedorById({
            idProveedorLaboratorio: data.idProveedorLaboratorio, transaction
        });
        if (!proveedor) throw errorOrden('Proveedor o laboratorio no encontrado', 404, 'NO_ENCONTRADO');
        if (!toPlain(proveedor).estado) throw errorOrden('El proveedor o laboratorio está inactivo', 422, 'CONFLICTO');
        return medicamentos;
    }

    static async validarRecepcion({ idOrdenCompra, detalles, idProveedorLaboratorio, transaction }) {
        const fila = await ordenCompraRepository.findForUpdate({ idOrdenCompra, transaction });
        if (!fila) throw errorOrden('Orden de compra no encontrada', 404, 'NO_ENCONTRADO');
        const orden = toPlain(fila);
        if (orden.estado !== 'APROBADA') throw errorOrden('Solo se pueden recibir órdenes aprobadas');
        const actual = toPlain(await ordenCompraRepository.findById({ idOrdenCompra, transaction }));
        if (idProveedorLaboratorio !== undefined && idProveedorLaboratorio !== orden.id_proveedor_laboratorio) {
            throw errorOrden('La compra debe pertenecer al proveedor de la orden');
        }
        const filasRecibidas = await ordenCompraRepository.findCantidadesRecibidas({ idOrdenCompra, transaction });
        const cantidades = cantidadesPorDetalle(actual.detallesOrden, filasRecibidas);
        const porId = new Map(cantidades.map(item => [item.detalle.id_detalle_orden_compra, item]));
        const solicitadas = new Map();
        for (const detalle of detalles) {
            if (!detalle.idDetalleOrdenCompra) {
                throw errorOrden('Cada detalle de una compra vinculada debe indicar su línea de orden');
            }
            const linea = porId.get(detalle.idDetalleOrdenCompra);
            if (!linea || linea.detalle.id_medicamento !== detalle.idMedicamento) {
                throw errorOrden('La línea de compra no corresponde a la orden seleccionada');
            }
            solicitadas.set(detalle.idDetalleOrdenCompra,
                (solicitadas.get(detalle.idDetalleOrdenCompra) || 0n) + BigInt(detalle.cantidad));
        }
        for (const [idDetalle, cantidad] of solicitadas) {
            if (cantidad > porId.get(idDetalle).pendiente) {
                throw errorOrden('La cantidad recibida supera la pendiente de la orden');
            }
        }
        return { orden, actual, cantidades, solicitadas };
    }

    static async registrarRecepcion({ recepcion, seguimiento, transaction, fechaHora }) {
        const { orden, actual, cantidades, solicitadas } = recepcion;
        const pendientes = cantidades.map(item => ({
            ...item,
            pendiente: item.pendiente - (solicitadas.get(item.detalle.id_detalle_orden_compra) || 0n)
        }));
        const seCompleto = pendientes.every(item => item.pendiente === 0n);
        if (seCompleto) {
            const [actualizadas] = await ordenCompraRepository.cerrarAutomaticamente({
                idOrdenCompra: orden.id_orden_compra, fechaHora, transaction
            });
            if (actualizadas !== 1) throw errorOrden('La orden no pudo cerrarse al completar su recepción');
        }
        const estadoDespues = seCompleto ? 'CERRADA' : orden.estado;
        const pendientesAntes = cantidades.reduce((total, item) => total + item.pendiente, 0n);
        const pendientesDespues = pendientes.reduce((total, item) => total + item.pendiente, 0n);
        await bitacoraAuditoriaService.registrar({
            ...seguimiento.evento,
            tipoEvento: 'ORDEN_COMPRA_RECIBIR',
            resultado: 'EXITO',
            registro: { tipo: 'ORDEN_COMPRA', id: orden.id_orden_compra },
            antes: snapshotOrden(orden, actual.detallesOrden, pendientesAntes),
            despues: snapshotOrden({ ...orden, estado: estadoDespues }, actual.detallesOrden, pendientesDespues),
            metadatos: { efecto: 'CONFIRMADO', cantidadDetalles: solicitadas.size,
                cantidadReferenciasOmitidas: 0 }
        }, { transaction });
        return {
            estado: estadoDespues,
            cantidadPendienteAntes: String(pendientesAntes),
            cantidadPendienteDespues: String(pendientesDespues)
        };
    }

    static async recalcularPorAnulacionCompra({ orden, ordenAntes, seguimiento, transaction }) {
        const actual = toPlain(await ordenCompraRepository.findById({
            idOrdenCompra: orden.id_orden_compra, transaction
        }));
        const recibidas = await ordenCompraRepository.findCantidadesRecibidas({
            idOrdenCompra: orden.id_orden_compra, transaction
        });
        const cantidades = cantidadesPorDetalle(actual.detallesOrden, recibidas);
        const pendiente = cantidades.reduce((total, item) => total + item.pendiente, 0n);
        if (orden.estado === 'CERRADA' && orden.motivo_cierre === null && pendiente > 0n) {
            const [actualizadas] = await ordenCompraRepository.reabrirCierreAutomatico({
                idOrdenCompra: orden.id_orden_compra, transaction
            });
            if (actualizadas !== 1) throw errorOrden('No se pudo reabrir la orden completada');
        }
        const resultado = await this.getOrdenById(orden.id_orden_compra, transaction);
        await bitacoraAuditoriaService.registrar({
            ...seguimiento.evento,
            tipoEvento: 'ORDEN_COMPRA_RECALCULAR',
            resultado: 'EXITO',
            registro: { tipo: 'ORDEN_COMPRA', id: orden.id_orden_compra },
            antes: snapshotOrden(ordenAntes, ordenAntes.detalles),
            despues: snapshotOrden(resultado, resultado.detalles),
            metadatos: { efecto: 'CONFIRMADO', cantidadDetalles: resultado.detalles.length,
                cantidadReferenciasOmitidas: 0 }
        }, { transaction });
        return resultado;
    }

    static async getOrdenes() {
        const fechaComercial = obtenerFechaOperacion().fechaComercial;
        const ordenes = await ordenCompraRepository.findAll();
        const recibidasPorOrden = new Map();
        for (const fila of await ordenCompraRepository.findCantidadesRecibidasPorOrden()) {
            const recibidas = recibidasPorOrden.get(fila.id_orden_compra) || [];
            recibidas.push(fila);
            recibidasPorOrden.set(fila.id_orden_compra, recibidas);
        }
        const resultado = [];
        for (const registro of ordenes) {
            const orden = toPlain(registro);
            resultado.push(toPublicOrden(registro,
                cantidadesPorDetalle(orden.detallesOrden,
                    recibidasPorOrden.get(orden.id_orden_compra) || []), fechaComercial));
        }
        return resultado;
    }

    static async getOrdenById(idOrdenCompra, transaction) {
        const registro = await ordenCompraRepository.findById({ idOrdenCompra, transaction });
        if (!registro) throw errorOrden('Orden de compra no encontrada', 404, 'NO_ENCONTRADO');
        const orden = toPlain(registro);
        const recibidas = await ordenCompraRepository.findCantidadesRecibidas({ idOrdenCompra, transaction });
        return toPublicOrden(registro, cantidadesPorDetalle(orden.detallesOrden, recibidas),
            obtenerFechaOperacion().fechaComercial);
    }
}
