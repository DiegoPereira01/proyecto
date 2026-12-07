import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppIcon } from '../../../components/AppIcon.jsx';
import { CatalogoState } from '../../../components/CatalogoState.jsx';
import { FeedbackMessage } from '../../../components/FeedbackMessage.jsx';
import { useConsulta } from '../../../hooks/useConsulta.js';
import { getApiErrorMessage } from '../../../utils/apiError.js';
import { getMedicamentos } from '../../medicamentos/services/medicamento.service.js';
import { getProveedoresLaboratorios } from '../../proveedores/services/proveedor-laboratorio.service.js';
import { CompraError } from '../components/CompraError.jsx';
import { createOrdenCompra, getOrdenCompra, getSugerenciasOrden, updateOrdenCompra } from '../services/orden-compra.service.js';
import '../styles/compras.css';

const cargarFormulario = async (idOrdenCompra) => {
  const [medicamentos, proveedores, respuestaOrden] = await Promise.all([
    getMedicamentos(), getProveedoresLaboratorios(),
    idOrdenCompra ? getOrdenCompra(idOrdenCompra) : Promise.resolve(null)
  ]);
  return { data: { medicamentos, proveedores, orden: respuestaOrden?.data || null } };
};

const lineasIniciales = orden => orden?.detalles.map((detalle, index) => ({
  key: index + 1, idMedicamento: String(detalle.idMedicamento), cantidadPedida: String(detalle.cantidadPedida)
})) || [{ key: 1, idMedicamento: '', cantidadPedida: '' }];

export const OrdenCompraFormPage = () => {
  const { idOrdenCompra } = useParams();
  const navigate = useNavigate();
  const consulta = useConsulta(cargarFormulario, idOrdenCompra ? `orden-${idOrdenCompra}` : 'nueva-orden',
    idOrdenCompra);
  const orden = consulta.data?.orden;
  const [proveedorId, setProveedorId] = useState('');
  const [detalles, setDetalles] = useState([{ key: 1, idMedicamento: '', cantidadPedida: '' }]);
  const [sugerencias, setSugerencias] = useState({ data: [] });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const nextKey = useRef(2);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!consulta.data) return;
    const actual = consulta.data.orden;
    setProveedorId(actual ? String(actual.idProveedorLaboratorio) : '');
    setDetalles(lineasIniciales(actual));
    nextKey.current = (actual?.detalles.length || 1) + 1;
  }, [consulta.data]);

  useEffect(() => {
    if (!proveedorId) {
      setSugerencias({ data: [] });
      return undefined;
    }
    let vigente = true;
    setSugerencias({ loading: true, data: [] });
    getSugerenciasOrden(proveedorId).then(response => {
      if (vigente) setSugerencias({ data: response.data });
    }).catch(failure => {
      if (vigente) setSugerencias({ error: getApiErrorMessage(failure), data: [] });
    });
    return () => { vigente = false; };
  }, [proveedorId]);

  const catalogo = consulta.data;
  const proveedoresActivos = catalogo?.proveedores.filter(proveedor => proveedor.estado) || [];
  const medicamentosActivos = catalogo?.medicamentos.filter(medicamento =>
    medicamento.estado && medicamento.idProveedorLaboratorio === Number(proveedorId)) || [];
  const sugerenciaPorMedicamento = new Map((sugerencias.data || []).map(sugerencia =>
    [sugerencia.idMedicamento, sugerencia]));

  const cambiarMedicamento = (key, id) => {
    const sugerencia = sugerenciaPorMedicamento.get(Number(id));
    setDetalles(actual => actual.map(linea => linea.key === key ? {
      ...linea, idMedicamento: id,
      cantidadPedida: sugerencia ? String(sugerencia.cantidadSugerida) : ''
    } : linea));
  };

  const guardar = async event => {
    event.preventDefault();
    if (inFlight.current || !catalogo) return;
    setError('');
    const ids = detalles.map(linea => linea.idMedicamento);
    if (!proveedorId || !ids.length || ids.some(id => !id)) {
      setError('Selecciona un proveedor y completa todas las líneas.');
      return;
    }
    if (new Set(ids).size !== ids.length) {
      setError('No se puede repetir un medicamento en la orden.');
      return;
    }
    const lineas = [];
    for (const [index, linea] of detalles.entries()) {
      const medicamento = catalogo.medicamentos.find(item => String(item.idMedicamento) === linea.idMedicamento);
      if (!medicamento?.estado || medicamento.idProveedorLaboratorio !== Number(proveedorId)) {
        setError(`Línea ${index + 1}: selecciona un medicamento activo del proveedor elegido.`);
        return;
      }
      if (!/^[1-9]\d*$/.test(linea.cantidadPedida) || Number(linea.cantidadPedida) > 2147483647) {
        setError(`Línea ${index + 1}: la cantidad debe ser un entero positivo dentro del límite permitido.`);
        return;
      }
      lineas.push({ idMedicamento: medicamento.idMedicamento, cantidadPedida: Number(linea.cantidadPedida) });
    }

    inFlight.current = true;
    setBusy(true);
    try {
      const data = { idProveedorLaboratorio: Number(proveedorId), detalles: lineas };
      const response = idOrdenCompra
        ? await updateOrdenCompra(idOrdenCompra, data)
        : await createOrdenCompra(data);
      if (active.current) navigate(`/ordenes-compra/${response.data.idOrdenCompra}`, { replace: true });
    } catch (failure) {
      if (active.current) {
        const status = failure.response?.status;
        setError(status === 401 ? 'Tu sesión ya no es válida. Inicia sesión nuevamente.'
          : status === 403 ? 'No tienes autorización para modificar órdenes.'
            : getApiErrorMessage(failure));
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  };

  if (consulta.loading) return <div className="catalogo-page compras-page"><CatalogoState loading message="Cargando catálogo y orden…" /></div>;
  if (consulta.error) return <div className="catalogo-page compras-page"><CompraError consulta={consulta} /></div>;
  if (idOrdenCompra && orden?.estado !== 'BORRADOR') {
    return <div className="catalogo-page compras-page"><CatalogoState title="Borrador no editable" message="Solo se pueden editar órdenes que continúan en estado BORRADOR." onRetry={consulta.retry} /></div>;
  }

  return <div className="catalogo-page compras-page compra-nueva-page">
    <Link className="back-link" to={idOrdenCompra ? `/ordenes-compra/${idOrdenCompra}` : '/ordenes-compra'}>
      <AppIcon name="arrowLeft" size={17} />Volver a órdenes
    </Link>
    <header className="page-heading"><div>
      <h2>{orden ? `Editar orden #${orden.idOrdenCompra}` : 'Crear borrador de orden'}</h2>
      <p>Preparar un pedido no registra existencias ni movimientos de inventario.</p>
    </div></header>
    <section className="catalogo-panel" aria-label="Formulario de orden de compra">
      {!proveedoresActivos.length ? <CatalogoState title="No hay proveedores activos" message="Activa un proveedor o laboratorio para preparar una orden." /> : <form className="compra-form" onSubmit={guardar}>
        <fieldset className="compra-form__cabecera" disabled={busy}>
          <legend>Proveedor / laboratorio</legend>
          <div className="form-field"><label htmlFor="orden-proveedor">Proveedor</label>
            <select id="orden-proveedor" value={proveedorId} onChange={event => {
              setProveedorId(event.target.value);
              setDetalles([{ key: nextKey.current++, idMedicamento: '', cantidadPedida: '' }]);
            }} required>
              <option value="">Selecciona un proveedor</option>
              {proveedoresActivos.map(proveedor => <option key={proveedor.idProveedorLaboratorio} value={proveedor.idProveedorLaboratorio}>{proveedor.nombre}</option>)}
            </select>
          </div>
        </fieldset>
        <section aria-label="Medicamentos de la orden">
          <div className="compra-form__heading"><h3>Líneas del pedido</h3><p>El Regente puede ajustar la cantidad sugerida antes de guardar el borrador.</p></div>
          {detalles.map((linea, index) => {
            const sugerencia = sugerenciaPorMedicamento.get(Number(linea.idMedicamento));
            const seleccionados = new Set(detalles.filter(item => item.key !== linea.key).map(item => item.idMedicamento));
            return <fieldset className="compra-linea" key={linea.key} disabled={busy}>
              <legend>Línea {index + 1}</legend>
              <div className="compra-linea__fields">
                <div className="form-field compra-linea__medicamento"><label htmlFor={`orden-med-${linea.key}`}>Medicamento</label>
                  <select id={`orden-med-${linea.key}`} value={linea.idMedicamento} onChange={event => cambiarMedicamento(linea.key, event.target.value)} required>
                    <option value="">Selecciona un medicamento activo</option>
                    {medicamentosActivos.map(medicamento => {
                      const sugerenciaMedicamento = sugerenciaPorMedicamento.get(medicamento.idMedicamento);
                      return <option key={medicamento.idMedicamento} value={medicamento.idMedicamento} disabled={seleccionados.has(String(medicamento.idMedicamento))}>
                        {medicamento.codigoMedicamento} · {medicamento.nombreComercial} · sugerido: {sugerenciaMedicamento?.cantidadSugerida ?? '—'}
                      </option>;
                    })}
                  </select>
                </div>
                <div className="form-field"><label htmlFor={`orden-cantidad-${linea.key}`}>Cantidad pedida</label>
                  <input id={`orden-cantidad-${linea.key}`} type="number" min="1" max="2147483647" step="1" value={linea.cantidadPedida} onChange={event => setDetalles(actual => actual.map(item => item.key === linea.key ? { ...item, cantidadPedida: event.target.value } : item))} required />
                  {sugerencia && <small className="form-field__help">Sugerencia: {sugerencia.cantidadSugerida} · Stock vendible: {sugerencia.stockVendible} · Mínimo: {sugerencia.stockMinimo}</small>}
                </div>
              </div>
              <div className="compra-linea__actions"><button className="button button--secondary" type="button" disabled={busy || detalles.length < 2} onClick={() => setDetalles(actual => actual.filter(item => item.key !== linea.key))}>Quitar línea</button></div>
            </fieldset>;
          })}
          <button className="button button--secondary" type="button" disabled={busy || sugerencias.loading || !proveedorId} onClick={() => setDetalles(actual => [...actual, { key: nextKey.current++, idMedicamento: '', cantidadPedida: '' }])}>Agregar medicamento</button>
          {sugerencias.error && <FeedbackMessage message={sugerencias.error} />}
          {sugerencias.loading && <p role="status">Calculando cantidades sugeridas…</p>}
        </section>
        <p className="compra-form__note">La sugerencia cubre únicamente la diferencia entre el stock mínimo y el stock vendible. La cantidad del pedido no reserva ni modifica existencias.</p>
        <FeedbackMessage message={error} />
        <div className="catalogo-form__actions">
          <Link className="button button--secondary" to={idOrdenCompra ? `/ordenes-compra/${idOrdenCompra}` : '/ordenes-compra'}>Cancelar</Link>
          <button className="button button--primary" type="submit" disabled={busy || sugerencias.loading || !proveedorId}>{busy ? 'Guardando…' : 'Guardar borrador'}</button>
        </div>
      </form>}
    </section>
  </div>;
};
