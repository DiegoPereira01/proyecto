'use strict';

module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable('orden_compra', {
            id_orden_compra: { type: Sequelize.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
            id_proveedor_laboratorio: { type: Sequelize.INTEGER, allowNull: false,
                references: { model: 'proveedor_laboratorio', key: 'id_proveedor_laboratorio' },
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
            id_usuario_creador: { type: Sequelize.INTEGER, allowNull: false,
                references: { model: 'usuario', key: 'id_usuario' },
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
            estado: { type: Sequelize.ENUM('BORRADOR', 'APROBADA', 'CERRADA', 'ANULADA'),
                allowNull: false, defaultValue: 'BORRADOR' },
            fecha_creacion: { type: Sequelize.DATE, allowNull: false },
            fecha_aprobacion: { type: Sequelize.DATE, allowNull: true },
            fecha_cierre: { type: Sequelize.DATE, allowNull: true },
            fecha_anulacion: { type: Sequelize.DATE, allowNull: true },
            motivo_cierre: { type: Sequelize.STRING(255), allowNull: true },
            motivo_anulacion: { type: Sequelize.STRING(255), allowNull: true }
        });

        await queryInterface.addIndex('orden_compra', ['estado', 'fecha_creacion'], {
            name: 'ix_orden_compra_estado_fecha'
        });

        await queryInterface.createTable('detalle_orden_compra', {
            id_detalle_orden_compra: { type: Sequelize.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
            id_orden_compra: { type: Sequelize.INTEGER, allowNull: false,
                references: { model: 'orden_compra', key: 'id_orden_compra' },
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
            id_medicamento: { type: Sequelize.INTEGER, allowNull: false,
                references: { model: 'medicamento', key: 'id_medicamento' },
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
            cantidad_pedida: { type: Sequelize.INTEGER, allowNull: false }
        });

        await queryInterface.addIndex('detalle_orden_compra', ['id_orden_compra', 'id_medicamento'], {
            unique: true, name: 'uq_orden_compra_medicamento'
        });
        await queryInterface.sequelize.query(
            'ALTER TABLE detalle_orden_compra ADD CONSTRAINT chk_detalle_orden_cantidad CHECK (cantidad_pedida > 0)'
        );

        await queryInterface.addColumn('compra', 'id_orden_compra', {
            type: Sequelize.INTEGER, allowNull: true
        });
        await queryInterface.addColumn('detalle_compra', 'id_detalle_orden_compra', {
            type: Sequelize.INTEGER, allowNull: true
        });
        await queryInterface.addConstraint('compra', {
            fields: ['id_orden_compra'], type: 'foreign key', name: 'fk_compra_orden_compra',
            references: { table: 'orden_compra', field: 'id_orden_compra' },
            onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
        });
        await queryInterface.addConstraint('detalle_compra', {
            fields: ['id_detalle_orden_compra'], type: 'foreign key', name: 'fk_detalle_compra_orden',
            references: { table: 'detalle_orden_compra', field: 'id_detalle_orden_compra' },
            onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
        });
        await queryInterface.addIndex('compra', ['id_orden_compra'], { name: 'ix_compra_orden_compra' });
        await queryInterface.addIndex('detalle_compra', ['id_detalle_orden_compra'], {
            name: 'ix_detalle_compra_orden_compra'
        });
    },

    async down(queryInterface) {
        const [ordenes] = await queryInterface.sequelize.query('SELECT COUNT(*) AS cantidad FROM orden_compra');
        const [compras] = await queryInterface.sequelize.query(
            'SELECT COUNT(*) AS cantidad FROM compra WHERE id_orden_compra IS NOT NULL'
        );
        if (String(ordenes[0].cantidad) !== '0' || String(compras[0].cantidad) !== '0') {
            throw new Error('No se puede retirar CU50: existen órdenes o compras vinculadas');
        }

        await queryInterface.removeConstraint('detalle_compra', 'fk_detalle_compra_orden');
        await queryInterface.removeConstraint('compra', 'fk_compra_orden_compra');
        await queryInterface.removeColumn('detalle_compra', 'id_detalle_orden_compra');
        await queryInterface.removeColumn('compra', 'id_orden_compra');
        await queryInterface.dropTable('detalle_orden_compra');
        await queryInterface.dropTable('orden_compra');
    }
};
