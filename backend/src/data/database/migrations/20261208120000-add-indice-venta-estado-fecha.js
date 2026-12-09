'use strict';

module.exports = {
    async up(queryInterface) {
        await queryInterface.addIndex('venta', ['estado_operacion', 'fecha_venta'], {
            name: 'ix_venta_estado_fecha'
        });
    },

    async down(queryInterface) {
        await queryInterface.removeIndex('venta', 'ix_venta_estado_fecha');
    }
};
