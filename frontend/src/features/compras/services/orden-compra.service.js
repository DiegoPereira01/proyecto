import { api } from '../../../api/api.js';

export const getOrdenesCompra = async () => {
  const response = await api.get('/ordenes-compra');
  return response.data;
};

export const getOrdenCompra = async (idOrdenCompra) => {
  const response = await api.get(`/ordenes-compra/${idOrdenCompra}`);
  return response.data;
};

export const getSugerenciasOrden = async (idProveedorLaboratorio) => {
  const response = await api.get(`/ordenes-compra/sugerencias/${idProveedorLaboratorio}`);
  return response.data;
};

export const createOrdenCompra = async (data) => {
  const response = await api.post('/ordenes-compra', data);
  return response.data;
};

export const updateOrdenCompra = async (idOrdenCompra, data) => {
  const response = await api.patch(`/ordenes-compra/${idOrdenCompra}`, data);
  return response.data;
};

export const aprobarOrdenCompra = async (idOrdenCompra) => {
  const response = await api.post(`/ordenes-compra/${idOrdenCompra}/aprobar`, {});
  return response.data;
};

export const cerrarOrdenCompra = async (idOrdenCompra, data) => {
  const response = await api.post(`/ordenes-compra/${idOrdenCompra}/cerrar`, data);
  return response.data;
};

export const anularOrdenCompra = async (idOrdenCompra, data) => {
  const response = await api.post(`/ordenes-compra/${idOrdenCompra}/anular`, data);
  return response.data;
};
