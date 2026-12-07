import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Sequelize = require('sequelize');
const seeder = require('../src/data/database/seeders/20261207120100-seed-orden-compra.js');

test('CU50 demo seeder inserta órdenes y detalles dentro de una transacción', async () => {
    const operaciones = [];
    const transaction = {};
    const queryInterface = {
        sequelize: {
            transaction: callback => callback(transaction)
        },
        bulkInsert: async (tabla, filas, opciones) => operaciones.push({ tabla, filas, opciones })
    };

    await seeder.up(queryInterface, Sequelize);

    assert.deepEqual(operaciones.map(({ tabla }) => tabla), ['orden_compra', 'detalle_orden_compra']);
    assert.ok(operaciones.every(({ opciones }) => opciones.transaction === transaction));
    assert.deepEqual(operaciones[0].filas.map(({ estado }) => estado), ['BORRADOR', 'APROBADA']);
    assert.equal(operaciones[1].filas.length, 4);
});

test('CU50 demo seeder no elimina órdenes que ya tienen compras vinculadas', async () => {
    let eliminaciones = 0;
    const queryInterface = {
        sequelize: {
            transaction: callback => callback({}),
            query: async () => [[{ cantidad: '1' }], {}]
        },
        bulkDelete: async () => { eliminaciones++; }
    };

    await assert.rejects(seeder.down(queryInterface, Sequelize), /existen compras vinculadas/);
    assert.equal(eliminaciones, 0);
});
