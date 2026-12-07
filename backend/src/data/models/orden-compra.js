'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class OrdenCompra extends Model {
        static associate(models) {
            OrdenCompra.belongsTo(models.ProveedorLaboratorio, {
                foreignKey: 'id_proveedor_laboratorio', as: 'proveedorLaboratorio',
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
            });
            OrdenCompra.belongsTo(models.Usuario, {
                foreignKey: 'id_usuario_creador', as: 'usuarioCreador',
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
            });
            OrdenCompra.hasMany(models.DetalleOrdenCompra, {
                foreignKey: 'id_orden_compra', as: 'detallesOrden',
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
            });
            OrdenCompra.hasMany(models.Compra, {
                foreignKey: 'id_orden_compra', as: 'comprasVinculadas',
                onDelete: 'RESTRICT', onUpdate: 'RESTRICT'
            });
        }
    }

    OrdenCompra.init({
        id_orden_compra: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
        id_proveedor_laboratorio: {
            type: DataTypes.INTEGER, allowNull: false,
            references: { model: 'proveedor_laboratorio', key: 'id_proveedor_laboratorio' }
        },
        id_usuario_creador: {
            type: DataTypes.INTEGER, allowNull: false,
            references: { model: 'usuario', key: 'id_usuario' }
        },
        estado: {
            type: DataTypes.ENUM('BORRADOR', 'APROBADA', 'CERRADA', 'ANULADA'),
            allowNull: false, defaultValue: 'BORRADOR'
        },
        fecha_creacion: { type: DataTypes.DATE, allowNull: false },
        fecha_aprobacion: { type: DataTypes.DATE, allowNull: true },
        fecha_cierre: { type: DataTypes.DATE, allowNull: true },
        fecha_anulacion: { type: DataTypes.DATE, allowNull: true },
        motivo_cierre: { type: DataTypes.STRING(255), allowNull: true },
        motivo_anulacion: { type: DataTypes.STRING(255), allowNull: true }
    }, {
        sequelize, modelName: 'OrdenCompra', tableName: 'orden_compra', timestamps: false
    });

    return OrdenCompra;
};
