import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/models/index.js';
import { reporteRepository } from '../src/data/repositories/reporte.repository.js';
import { materializarMedicamentoSinMovimiento } from '../src/business/services/reporte.materializacion.js';
import { CATALOGO_AUDITORIA } from '../src/shared/constants/auditoria.js';
import { identificarOperacionAuditoria } from '../src/shared/constants/auditoria-operaciones.js';
import { prepararEventoAuditoria } from '../src/business/validators/auditoria.validator.js';

test('CU51 consulta valores agregados con estado y rango parametrizados, sin datos de venta anulada', async t => {
    const rows = [{ id_medicamento: 7, codigo_medicamento: 'PAR001',
        nombre_comercial: 'Paracetamol 500 mg', existencias: '12',
        fecha_ultima_venta: '2026-01-15 12:30:00', valor_inmovilizado: '123.45' }];
    const query = t.mock.method(db.sequelize, 'query', async (sql, options) =>
        sql.startsWith('SELECT COUNT(*)') ? [{ total: '1' }] : rows);
    const resultado = await reporteRepository.consultarMedicamentosSinMovimiento({
        desdeFechaHora: '2026-02-01 00:00:00', hastaFechaHora: '2026-02-28 23:59:59.999999',
        pagina: 2, limite: 7
    }, { transaction: {} });

    assert.deepEqual(resultado, { total: 1, rows });
    assert.equal(query.mock.callCount(), 2);
    const [sqlConteo, opcionesConteo] = query.mock.calls[0].arguments;
    const [sqlDetalle, opcionesDetalle] = query.mock.calls[1].arguments;
    for (const sql of [sqlConteo, sqlDetalle]) {
        assert.match(sql, /detalle_venta/);
        assert.match(sql, /estado_operacion = 'CONFIRMADA'/);
        assert.match(sql, /fecha_venta BETWEEN :desdeFechaHora AND :hastaFechaHora/);
        assert.match(sql, /ventas_periodo\.id_medicamento IS NULL/);
        assert.doesNotMatch(sql, /FOR UPDATE|SUM\(DISTINCT/i);
    }
    assert.match(sqlDetalle, /SUM\(cantidad_fisica \* costo_unitario_promedio\)/);
    assert.deepEqual(opcionesConteo.replacements, {
        desdeFechaHora: '2026-02-01 00:00:00', hastaFechaHora: '2026-02-28 23:59:59.999999'
    });
    assert.deepEqual(opcionesDetalle.replacements, {
        desdeFechaHora: '2026-02-01 00:00:00', hastaFechaHora: '2026-02-28 23:59:59.999999',
        limite: 7, offset: 7
    });
});

test('CU51 materializa campos públicos y conserva null para medicamento sin ventas', () => {
    assert.deepEqual(materializarMedicamentoSinMovimiento({
        id_medicamento: 7, codigo_medicamento: 'PAR001', nombre_comercial: 'Paracetamol 500 mg',
        existencias: '12', fecha_ultima_venta: null, valor_inmovilizado: '0.00'
    }), {
        idMedicamento: 7, codigoMedicamento: 'PAR001', nombreComercial: 'Paracetamol 500 mg',
        existencias: '12', fechaUltimaVenta: null, valorInmovilizado: '0.00'
    });
});

test('CU51 clasifica la ruta y registra solo el tamaño de página en auditoría', () => {
    assert.deepEqual(CATALOGO_AUDITORIA.REPORTE_MEDICAMENTOS_SIN_MOVIMIENTO_CONSULTAR,
        { modulo: 'REPORTES', accion: 'CONSULTAR_SIN_MOVIMIENTO', perfil: null, transaccionExito: false });
    for (const metodo of ['GET', 'HEAD']) {
        assert.equal(identificarOperacionAuditoria(metodo, '/api/reportes/medicamentos-sin-movimiento'),
            'REPORTES.CONSULTAR_SIN_MOVIMIENTO');
    }
    const evento = prepararEventoAuditoria({
        tipoEvento: 'REPORTE_MEDICAMENTOS_SIN_MOVIMIENTO_CONSULTAR', resultado: 'EXITO',
        responsable: { idUsuario: 2, idRol: 2, nombreUsuario: 'regente' },
        contexto: { correlacion: 'a'.repeat(32), direccionIp: null, procedenciaIp: 'NO_DISPONIBLE' },
        metadatos: { cantidadResultados: 25, desde: 'fecha-privada', detalle: ['privado'] }
    });
    assert.deepEqual(evento.metadatos, { cantidadResultados: 25 });
});
