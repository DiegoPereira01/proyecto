import db from '../models/index.js';

const { OrdenCompra, DetalleOrdenCompra, Compra, ProveedorLaboratorio, Usuario,
    Medicamento, ExistenciaMedicamento, Sequelize } = db;
const { fn, col } = Sequelize;

const atributosOrden = [
    'id_orden_compra', 'id_proveedor_laboratorio', 'id_usuario_creador', 'estado',
    'motivo_cierre', 'motivo_anulacion',
    [fn('DATE_FORMAT', col('OrdenCompra.fecha_creacion'), '%Y-%m-%d %H:%i:%s'), 'fecha_creacion'],
    [fn('DATE_FORMAT', col('OrdenCompra.fecha_aprobacion'), '%Y-%m-%d %H:%i:%s'), 'fecha_aprobacion'],
    [fn('DATE_FORMAT', col('OrdenCompra.fecha_cierre'), '%Y-%m-%d %H:%i:%s'), 'fecha_cierre'],
    [fn('DATE_FORMAT', col('OrdenCompra.fecha_anulacion'), '%Y-%m-%d %H:%i:%s'), 'fecha_anulacion']
];

const relacionesOrden = () => [
    { model: ProveedorLaboratorio, as: 'proveedorLaboratorio',
        attributes: ['id_proveedor_laboratorio', 'nombre', 'estado'] },
    { model: Usuario, as: 'usuarioCreador', attributes: ['id_usuario', 'nombre_usuario'] },
    { model: Compra, as: 'comprasVinculadas',
        attributes: ['id_compra', 'estado_operacion', 'fecha_compra'] },
    {
        model: DetalleOrdenCompra, as: 'detallesOrden',
        attributes: ['id_detalle_orden_compra', 'id_orden_compra', 'id_medicamento', 'cantidad_pedida'],
        include: [{
            model: Medicamento, as: 'medicamento',
            attributes: ['id_medicamento', 'id_proveedor_laboratorio', 'codigo_medicamento',
                'nombre_comercial', 'forma_farmaceutica', 'presentacion', 'unidad_inventario',
                'stock_minimo', 'estado'],
            include: [{
                model: ExistenciaMedicamento, as: 'existencias',
                attributes: ['cantidad_fisica', 'fecha_vencimiento', 'precision_vencimiento']
            }]
        }]
    }
];

export class ordenCompraRepository {
    static async findMedicamentosParaSugerencias({ idProveedorLaboratorio }) {
        return Medicamento.findAll({
            where: { id_proveedor_laboratorio: idProveedorLaboratorio, estado: true },
            attributes: ['id_medicamento', 'id_proveedor_laboratorio', 'codigo_medicamento',
                'nombre_comercial', 'forma_farmaceutica', 'presentacion', 'unidad_inventario',
                'stock_minimo', 'estado'],
            include: [{
                model: ExistenciaMedicamento, as: 'existencias',
                attributes: ['cantidad_fisica', 'fecha_vencimiento', 'precision_vencimiento']
            }],
            order: [['id_medicamento', 'ASC'], ['existencias', 'id_existencia', 'ASC']]
        });
    }

    static async findForUpdate({ idOrdenCompra, transaction }) {
        return OrdenCompra.findByPk(idOrdenCompra, { transaction, lock: transaction.LOCK.UPDATE });
    }

    static async findById({ idOrdenCompra, transaction } = {}) {
        return OrdenCompra.findByPk(idOrdenCompra, {
            transaction, attributes: atributosOrden, include: relacionesOrden(),
            order: [[{ model: DetalleOrdenCompra, as: 'detallesOrden' }, 'id_detalle_orden_compra', 'ASC']]
        });
    }

    static async findAll() {
        return OrdenCompra.findAll({
            attributes: atributosOrden, include: relacionesOrden(),
            order: [['fecha_creacion', 'DESC'], ['id_orden_compra', 'DESC'],
                [{ model: DetalleOrdenCompra, as: 'detallesOrden' }, 'id_detalle_orden_compra', 'ASC']]
        });
    }

    static async create({ data, transaction }) {
        return OrdenCompra.create({ ...data,
            fecha_creacion: fn('STR_TO_DATE', data.fecha_creacion, '%Y-%m-%d %H:%i:%s')
        }, { transaction });
    }

    static async createDetalle({ data, transaction }) {
        return DetalleOrdenCompra.create(data, { transaction });
    }

    static async deleteDetalles({ idOrdenCompra, transaction }) {
        return DetalleOrdenCompra.destroy({ where: { id_orden_compra: idOrdenCompra }, transaction });
    }

    static async update({ idOrdenCompra, estadoAnterior, data, transaction }) {
        return OrdenCompra.update(data, {
            where: { id_orden_compra: idOrdenCompra, estado: estadoAnterior }, transaction
        });
    }

    static async findCantidadesRecibidas({ idOrdenCompra, transaction }) {
        const filas = await db.sequelize.query(`
            SELECT d.id_detalle_orden_compra,
                COALESCE(SUM(CASE WHEN c.estado_operacion = 'CONFIRMADA' THEN dc.cantidad ELSE 0 END), 0)
                    AS cantidad_recibida
            FROM detalle_orden_compra d
            LEFT JOIN detalle_compra dc
                ON dc.id_detalle_orden_compra = d.id_detalle_orden_compra
            LEFT JOIN compra c ON c.id_compra = dc.id_compra
            WHERE d.id_orden_compra = :idOrdenCompra
            GROUP BY d.id_detalle_orden_compra
            ORDER BY d.id_detalle_orden_compra
        `, { replacements: { idOrdenCompra }, transaction, type: Sequelize.QueryTypes.SELECT });
        return filas;
    }

    static async findCantidadesRecibidasPorOrden() {
        return db.sequelize.query(`
            SELECT d.id_orden_compra, d.id_detalle_orden_compra,
                COALESCE(SUM(CASE WHEN c.estado_operacion = 'CONFIRMADA' THEN dc.cantidad ELSE 0 END), 0)
                    AS cantidad_recibida
            FROM detalle_orden_compra d
            LEFT JOIN detalle_compra dc
                ON dc.id_detalle_orden_compra = d.id_detalle_orden_compra
            LEFT JOIN compra c ON c.id_compra = dc.id_compra
            GROUP BY d.id_orden_compra, d.id_detalle_orden_compra
            ORDER BY d.id_orden_compra, d.id_detalle_orden_compra
        `, { type: Sequelize.QueryTypes.SELECT });
    }

    static async countComprasVigentes({ idOrdenCompra, transaction }) {
        return Compra.count({ where: { id_orden_compra: idOrdenCompra, estado_operacion: 'CONFIRMADA' },
            transaction });
    }

    static async cerrarAutomaticamente({ idOrdenCompra, fechaHora, transaction }) {
        return OrdenCompra.update({
            estado: 'CERRADA', fecha_cierre: fn('STR_TO_DATE', fechaHora, '%Y-%m-%d %H:%i:%s'),
            motivo_cierre: null
        }, { where: { id_orden_compra: idOrdenCompra, estado: 'APROBADA' }, transaction });
    }

    static async reabrirCierreAutomatico({ idOrdenCompra, transaction }) {
        return OrdenCompra.update({
            estado: 'APROBADA', fecha_cierre: null
        }, { where: { id_orden_compra: idOrdenCompra, estado: 'CERRADA',
            motivo_cierre: null }, transaction });
    }
}
