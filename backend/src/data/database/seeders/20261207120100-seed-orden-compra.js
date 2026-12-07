'use strict';

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.bulkInsert('orden_compra', [
                {
                    id_orden_compra: 1,
                    id_proveedor_laboratorio: 1,
                    id_usuario_creador: 2,
                    estado: 'BORRADOR',
                    fecha_creacion: '2026-12-07 08:00:00',
                    fecha_aprobacion: null,
                    fecha_cierre: null,
                    fecha_anulacion: null,
                    motivo_cierre: null,
                    motivo_anulacion: null
                },
                {
                    id_orden_compra: 2,
                    id_proveedor_laboratorio: 1,
                    id_usuario_creador: 2,
                    estado: 'APROBADA',
                    fecha_creacion: '2026-12-07 09:00:00',
                    fecha_aprobacion: '2026-12-07 09:30:00',
                    fecha_cierre: null,
                    fecha_anulacion: null,
                    motivo_cierre: null,
                    motivo_anulacion: null
                }
            ], { transaction });

            await queryInterface.bulkInsert('detalle_orden_compra', [
                { id_detalle_orden_compra: 1, id_orden_compra: 1, id_medicamento: 1, cantidad_pedida: 30 },
                { id_detalle_orden_compra: 2, id_orden_compra: 1, id_medicamento: 3, cantidad_pedida: 20 },
                { id_detalle_orden_compra: 3, id_orden_compra: 2, id_medicamento: 1, cantidad_pedida: 100 },
                { id_detalle_orden_compra: 4, id_orden_compra: 2, id_medicamento: 3, cantidad_pedida: 50 }
            ], { transaction });
        });
    },

    async down(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async transaction => {
            const [rows] = await queryInterface.sequelize.query(
                'SELECT COUNT(*) AS cantidad FROM compra WHERE id_orden_compra IN (1, 2)',
                { transaction }
            );
            if (String(rows[0].cantidad) !== '0') {
                throw new Error('No se pueden retirar las órdenes demo: existen compras vinculadas');
            }

            await queryInterface.bulkDelete('detalle_orden_compra', {
                id_detalle_orden_compra: { [Sequelize.Op.in]: [1, 2, 3, 4] }
            }, { transaction });
            await queryInterface.bulkDelete('orden_compra', {
                id_orden_compra: { [Sequelize.Op.in]: [1, 2] }
            }, { transaction });
        });
    }
};
