import test from 'node:test';
import assert from 'node:assert/strict';
import { medicamentoRepository } from '../src/data/repositories/medicamento.repository.js';
import { ordenCompraRepository } from '../src/data/repositories/orden-compra.repository.js';
import { ordenCompraService } from '../src/business/services/orden-compra.service.js';
import { bitacoraAuditoriaService } from '../src/business/services/bitacora-auditoria.service.js';
import { prepararEventoAuditoria } from '../src/business/validators/auditoria.validator.js';
import { ROLES } from '../src/shared/constants/roles.js';

const conSustituciones = async (objeto, sustituciones, ejecutar) => {
    const originales = new Map(Object.keys(sustituciones).map(clave =>
        [clave, Object.getOwnPropertyDescriptor(objeto, clave)]));
    Object.assign(objeto, sustituciones);
    try {
        await ejecutar();
    } finally {
        for (const [clave, descriptor] of originales) {
            if (descriptor) Object.defineProperty(objeto, clave, descriptor);
            else delete objeto[clave];
        }
    }
};

const ordenRecibible = () => ({
    id_orden_compra: 12,
    id_proveedor_laboratorio: 3,
    estado: 'APROBADA',
    detallesOrden: [{ id_detalle_orden_compra: 21, id_medicamento: 8, cantidad_pedida: 10 }]
});

test('CU50: sugerencia usa máximo entre cero y stock mínimo menos stock vendible', async () => {
    await conSustituciones(medicamentoRepository, {
        findProveedorById: async () => ({ estado: true })
    }, async () => conSustituciones(ordenCompraRepository, {
        findMedicamentosParaSugerencias: async () => [
            { id_medicamento: 8, codigo_medicamento: 'MED001', nombre_comercial: 'Medicamento',
                forma_farmaceutica: 'Tableta', presentacion: 'Caja', unidad_inventario: 'unidad',
                stock_minimo: 10, estado: true, existencias: [
                    { cantidad_fisica: 7, fecha_vencimiento: '9999-12-31', precision_vencimiento: 'DIA' },
                    { cantidad_fisica: 4, fecha_vencimiento: '2000-01-01', precision_vencimiento: 'DIA' }
                ] },
            { id_medicamento: 9, codigo_medicamento: 'MED002', nombre_comercial: 'Otro',
                forma_farmaceutica: 'Tableta', presentacion: 'Caja', unidad_inventario: 'unidad',
                stock_minimo: 4, estado: true, existencias: [
                    { cantidad_fisica: 7, fecha_vencimiento: '9999-12-31', precision_vencimiento: 'DIA' }
                ] }
        ]
    }, async () => {
        const sugerencias = await ordenCompraService.getSugerencias(3);
        assert.deepEqual(sugerencias.map(({ stockVendible, cantidadSugerida }) =>
            [stockVendible, cantidadSugerida]), [[7, 3], [7, 0]]);
    }));
});

test('CU50: eventos de recepción cumplen el contrato de auditoría transaccional', () => {
    const evento = prepararEventoAuditoria({
        tipoEvento: 'ORDEN_COMPRA_RECIBIR',
        resultado: 'EXITO',
        contexto: { correlacion: 'a'.repeat(32), direccionIp: null, procedenciaIp: 'NO_DISPONIBLE' },
        responsable: { idUsuario: 1, nombreUsuario: 'administrador', idRol: ROLES.ADMINISTRADOR },
        registro: { tipo: 'ORDEN_COMPRA', id: 12 },
        antes: { estado: 'APROBADA', idProveedorLaboratorio: 3, cantidadDetalles: 1, cantidadPendiente: '6' },
        despues: { estado: 'CERRADA', idProveedorLaboratorio: 3, cantidadDetalles: 1, cantidadPendiente: '0' },
        metadatos: { efecto: 'CONFIRMADO', cantidadDetalles: 1, cantidadReferenciasOmitidas: 0 }
    });
    assert.equal(evento.tipo_evento, 'ORDEN_COMPRA_RECIBIR');
    assert.equal(evento.resultado, 'EXITO');
    assert.equal(evento.despues.cantidadPendiente, '0');
    assert.equal(evento.metadatos.efecto, 'CONFIRMADO');
});

test('CU50: recepción valida línea, medicamento y cantidad pendiente', async () => {
    const orden = ordenRecibible();
    await conSustituciones(ordenCompraRepository, {
        findForUpdate: async () => orden,
        findById: async () => orden,
        findCantidadesRecibidas: async () => [
            { id_detalle_orden_compra: 21, cantidad_recibida: '4' }
        ]
    }, async () => {
        const valida = await ordenCompraService.validarRecepcion({
            idOrdenCompra: 12,
            detalles: [{ idDetalleOrdenCompra: 21, idMedicamento: 8, cantidad: 6 }],
            transaction: {}
        });
        assert.equal(valida.cantidades[0].pendiente, 6n);
        await assert.rejects(ordenCompraService.validarRecepcion({
            idOrdenCompra: 12,
            detalles: [{ idDetalleOrdenCompra: 21, idMedicamento: 8, cantidad: 7 }],
            transaction: {}
        }), /supera la pendiente/);
        await assert.rejects(ordenCompraService.validarRecepcion({
            idOrdenCompra: 12,
            detalles: [{ idDetalleOrdenCompra: 22, idMedicamento: 8, cantidad: 1 }],
            transaction: {}
        }), /no corresponde a la orden/);
    });
});

test('CU50: recepción completa cierra automáticamente; parcial conserva APROBADA', async () => {
    const auditoria = [];
    await conSustituciones(ordenCompraRepository, {
        cerrarAutomaticamente: async () => [1]
    }, async () => conSustituciones(bitacoraAuditoriaService, {
        registrar: async (evento) => auditoria.push(evento)
    }, async () => {
        const base = {
            orden: ordenRecibible(),
            actual: { detallesOrden: ordenRecibible().detallesOrden },
            cantidades: [{ detalle: ordenRecibible().detallesOrden[0], recibida: 4n, pendiente: 6n }],
            solicitadas: new Map([[21, 6n]])
        };
        const completa = await ordenCompraService.registrarRecepcion({
            recepcion: base, seguimiento: { evento: {} }, transaction: {}, fechaHora: '2026-12-07 10:00:00'
        });
        assert.equal(completa.estado, 'CERRADA');
        assert.equal(completa.cantidadPendienteDespues, '0');

        const parcial = await ordenCompraService.registrarRecepcion({
            recepcion: { ...base, solicitadas: new Map([[21, 2n]]) },
            seguimiento: { evento: {} }, transaction: {}, fechaHora: '2026-12-07 10:00:00'
        });
        assert.equal(parcial.estado, 'APROBADA');
        assert.equal(parcial.cantidadPendienteDespues, '4');
        assert.deepEqual(auditoria.map(evento => evento.tipoEvento),
            ['ORDEN_COMPRA_RECIBIR', 'ORDEN_COMPRA_RECIBIR']);
        assert.ok(auditoria.every(evento => evento.resultado === 'EXITO' &&
            evento.metadatos.efecto === 'CONFIRMADO'));
    }));
});

test('CU50: anular compra reabre cierres automáticos, pero conserva cierres manuales', async () => {
    let estado = 'CERRADA';
    let reversiones = 0;
    const recibidas = [{ id_detalle_orden_compra: 21, cantidad_recibida: '6' }];
    const detalle = {
        id_detalle_orden_compra: 21, id_medicamento: 8, cantidad_pedida: 10,
        medicamento: { id_medicamento: 8, codigo_medicamento: 'MED008',
            nombre_comercial: 'Medicamento', forma_farmaceutica: 'Tableta',
            presentacion: 'Caja', unidad_inventario: 'unidad', stock_minimo: 5,
            estado: true, existencias: [] }
    };
    const orden = () => ({
        id_orden_compra: 12, id_proveedor_laboratorio: 3, estado,
        motivo_cierre: null,
        detallesOrden: [detalle],
        proveedorLaboratorio: null, usuarioCreador: null, comprasVinculadas: []
    });
    const auditados = [];
    await conSustituciones(ordenCompraRepository, {
        findById: async () => orden(),
        findCantidadesRecibidas: async () => recibidas,
        reabrirCierreAutomatico: async () => { reversiones++; estado = 'APROBADA'; return [1]; }
    }, async () => conSustituciones(bitacoraAuditoriaService, {
        registrar: async evento => auditados.push(evento)
    }, async () => {
        const base = orden();
        const resultado = await ordenCompraService.recalcularPorAnulacionCompra({
            orden: base,
            ordenAntes: { ...base, detalles: [{
                idDetalleOrdenCompra: 21, cantidadPedida: 10, cantidadRecibida: 10,
                cantidadPendiente: 0
            }] },
            seguimiento: { evento: {} },
            transaction: {}
        });
        assert.equal(resultado.estado, 'APROBADA');
        assert.equal(resultado.cantidadPendienteTotal, 4);
        assert.equal(reversiones, 1);
        assert.equal(auditados[0].tipoEvento, 'ORDEN_COMPRA_RECALCULAR');
        assert.equal(auditados[0].resultado, 'EXITO');
        assert.equal(auditados[0].metadatos.efecto, 'CONFIRMADO');

        estado = 'CERRADA';
        const manual = { ...base, motivo_cierre: 'Cierre manual' };
        await ordenCompraService.recalcularPorAnulacionCompra({
            orden: manual,
            ordenAntes: { ...manual, detalles: base.detallesOrden },
            seguimiento: { evento: {} },
            transaction: {}
        });
        assert.equal(reversiones, 1);
        assert.equal(estado, 'CERRADA');
    }));
});
