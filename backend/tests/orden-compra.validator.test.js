import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenCompraValidator } from '../src/business/validators/orden-compra.validator.js';

const ordenValida = () => ({
    idProveedorLaboratorio: 3,
    detalles: [{ idMedicamento: 8, cantidadPedida: 14 }, { idMedicamento: 9, cantidadPedida: 2 }]
});

test('Orden de compra: valida proveedor y líneas con cantidades positivas', () => {
    assert.deepEqual(ordenCompraValidator.validateCreate(ordenValida()).data, ordenValida());
    for (const datos of [
        { ...ordenValida(), idProveedorLaboratorio: 0 },
        { ...ordenValida(), detalles: [] },
        { ...ordenValida(), detalles: [{ idMedicamento: 8, cantidadPedida: 0 }] },
        { ...ordenValida(), detalles: [{ idMedicamento: 8, cantidadPedida: 1.5 }] },
        { ...ordenValida(), detalles: [{ idMedicamento: 2147483648, cantidadPedida: 1 }] },
        { ...ordenValida(), idUsuarioCreador: 1 },
        { ...ordenValida(), detalles: [{ idMedicamento: 8, cantidadPedida: 1, costoUnitario: '1' }] }
    ]) {
        assert.equal(ordenCompraValidator.validateCreate(datos).success, false);
    }
});

test('Orden de compra: no permite líneas duplicadas y valida motivos estrictamente', () => {
    const duplicada = { ...ordenValida(), detalles: [
        { idMedicamento: 8, cantidadPedida: 1 }, { idMedicamento: 8, cantidadPedida: 2 }
    ] };
    assert.equal(ordenCompraValidator.validateCreate(duplicada).success, false);
    assert.deepEqual(ordenCompraValidator.validateMotivo({ motivo: '  Recepción parcial  ' }).data,
        { motivo: 'Recepción parcial' });
    for (const body of [undefined, {}, { motivo: '  ' }, { motivo: 'a'.repeat(256) },
        { motivo: 'Motivo', estado: 'ANULADA' }]) {
        assert.equal(ordenCompraValidator.validateMotivo(body).success, false);
    }
});

test('Orden de compra: IDs de ruta y query sin campos adicionales', () => {
    assert.deepEqual(ordenCompraValidator.validateId({ idOrdenCompra: '2147483647' }).data,
        { idOrdenCompra: 2147483647 });
    assert.deepEqual(ordenCompraValidator.validateProveedor({ idProveedorLaboratorio: '3' }).data,
        { idProveedorLaboratorio: 3 });
    assert.equal(ordenCompraValidator.validateEmpty({}).success, true);
    for (const idOrdenCompra of ['0', '-1', '1.5', ' 1', '1\n', '2147483648', 1]) {
        assert.equal(ordenCompraValidator.validateId({ idOrdenCompra }).success, false);
    }
    assert.equal(ordenCompraValidator.validateEmpty({ page: '1' }).success, false);
});
