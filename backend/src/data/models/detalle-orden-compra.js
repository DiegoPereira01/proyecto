'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class DetalleOrdenCompra extends Model {
        static associate(models) {
            DetalleOrdenCompra.belongsTo(models.OrdenCompra, {
                foreignKey: 'id_orden_compra', as: 'ordenCompra',
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
            });
            DetalleOrdenCompra.belongsTo(models.Medicamento, {
                foreignKey: 'id_medicamento', as: 'medicamento',
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
            });
            DetalleOrdenCompra.hasMany(models.DetalleCompra, {
                foreignKey: 'id_detalle_orden_compra', as: 'detallesCompra',
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
            });
        }
    }

    DetalleOrdenCompra.init({
        id_detalle_orden_compra: {
            type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true
        },
        id_orden_compra: {
            type: DataTypes.INTEGER, allowNull: false,
            references: { model: 'orden_compra', key: 'id_orden_compra' }
        },
        id_medicamento: {
            type: DataTypes.INTEGER, allowNull: false,
            references: { model: 'medicamento', key: 'id_medicamento' }
        },
        cantidad_pedida: { type: DataTypes.INTEGER, allowNull: false }
    }, {
        sequelize, modelName: 'DetalleOrdenCompra', tableName: 'detalle_orden_compra', timestamps: false
    });

    return DetalleOrdenCompra;
};
