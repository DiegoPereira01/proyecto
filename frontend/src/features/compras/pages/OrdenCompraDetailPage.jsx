import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppIcon } from '../../../components/AppIcon.jsx';
import { CatalogoState } from '../../../components/CatalogoState.jsx';
import { FeedbackMessage } from '../../../components/FeedbackMessage.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useConsulta } from '../../../hooks/useConsulta.js';
import { getApiErrorMessage } from '../../../utils/apiError.js';
import { ROLES } from '../../../constants/roles.js';
import { anularOrdenCompra, aprobarOrdenCompra, cerrarOrdenCompra, getOrdenCompra } from '../services/orden-compra.service.js';
import '../styles/compras.css';

const consultarOrden = async id => getOrdenCompra(id);

export const OrdenCompraDetailPage = () => {
  const { idOrdenCompra } = useParams();
  const { usuario } = useAuth();
  const consulta = useConsulta(consultarOrden, idOrdenCompra, idOrdenCompra);
  const [resultado, setResultado] = useState(null);
  const [accion, setAccion] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState();
  const [busy, setBusy] = useState(false);
  const [requiereConsulta, setRequiereConsulta] = useState(false);
  const inFlight = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const orden = consulta.loading || consulta.error ? undefined : resultado || consulta.data;
  const actualizar = () => {
    if (inFlight.current) return;
    setResultado(null); setError(''); setStatus(undefined); setRequiereConsulta(false); consulta.retry();
  };
  const ejecutar = async tipo => {
    if (inFlight.current || requiereConsulta || status === 401 || status === 403) return;
    if ((tipo === 'cerrar' || tipo === 'anular') && !motivo.trim()) {
      setError('Indica el motivo obligatorio para esta operación.');
      return;
    }
    inFlight.current = true; setBusy(true); setError(''); setStatus(undefined);
    try {
      const response = tipo === 'aprobar' ? await aprobarOrdenCompra(idOrdenCompra)
        : tipo === 'cerrar' ? await cerrarOrdenCompra(idOrdenCompra, { motivo })
          : await anularOrdenCompra(idOrdenCompra, { motivo });
      if (active.current) { setResultado(response.data); setAccion(''); setMotivo(''); }
    } catch (failure) {
      if (active.current) {
        const codigo = failure.response?.status;
        setError(codigo === 401 ? 'Tu sesión ya no es válida. Inicia sesión nuevamente.'
          : codigo === 403 ? 'No tienes autorización para modificar esta orden.'
            : !codigo || codigo >= 500 ? 'No se pudo confirmar el resultado. Actualiza la orden antes de reintentar.'
              : getApiErrorMessage(failure));
        setStatus(codigo);
        setRequiereConsulta(!codigo || codigo === 404 || codigo === 409 || codigo >= 500);
      }
    } finally { inFlight.current = false; if (active.current) setBusy(false); }
  };

  if (consulta.loading) return <div className="catalogo-page compras-page"><CatalogoState loading message="Cargando orden…" /></div>;
  if (consulta.error) return <div className="catalogo-page compras-page"><CatalogoState title="Orden no disponible" message={consulta.error} onRetry={consulta.retry} /></div>;

  const administrador = usuario.idRol === ROLES.ADMINISTRADOR;
  const regente = usuario.idRol === ROLES.REGENTE;
  return <div className="catalogo-page compras-page">
    <Link className="back-link" to="/ordenes-compra"><AppIcon name="arrowLeft" size={17} />Volver a órdenes</Link>
    <header className="page-heading"><div><h2>Orden #{orden.idOrdenCompra}</h2><p>El pedido no altera inventario; solo las compras recibidas registran existencias.</p></div>
      <span className={`compra-estado orden-estado orden-estado--${orden.estado.toLowerCase()}`}>{orden.estado}</span>
    </header>
    <FeedbackMessage message={error} />
    {status === 401 && <a className="button button--primary" href="/login">Ir al inicio de sesión</a>}
    {requiereConsulta && <button className="button button--secondary" type="button" onClick={actualizar} disabled={busy}>Consultar estado actual</button>}
    <section className="catalogo-panel" aria-label="Datos de la orden">
      <div className="catalogo-toolbar"><h3>Datos del pedido</h3><button className="button button--secondary" type="button" onClick={actualizar} disabled={consulta.loading || busy || status === 401 || status === 403}>Actualizar</button></div>
      <dl className="catalogo-detail compra-detail">
        <div><dt>Proveedor / laboratorio</dt><dd>{orden.proveedorLaboratorio?.nombre || `Proveedor #${orden.idProveedorLaboratorio}`}</dd></div>
        <div><dt>Creada por</dt><dd>{orden.usuarioCreador?.nombreUsuario || `Usuario #${orden.idUsuarioCreador}`}</dd></div>
        <div><dt>Fecha de creación</dt><dd>{orden.fechaCreacion || '—'}</dd></div>
        <div><dt>Fecha de aprobación</dt><dd>{orden.fechaAprobacion || '—'}</dd></div>
        <div><dt>Fecha de cierre</dt><dd>{orden.fechaCierre || '—'}</dd></div>
        <div><dt>Fecha de anulación</dt><dd>{orden.fechaAnulacion || '—'}</dd></div>
        {orden.motivoCierre && <div><dt>Motivo de cierre manual</dt><dd>{orden.motivoCierre}</dd></div>}
        {orden.motivoAnulacion && <div><dt>Motivo de anulación</dt><dd>{orden.motivoAnulacion}</dd></div>}
      </dl>
      <div className="catalogo-form__actions orden-actions">
        {regente && orden.estado === 'BORRADOR' && <Link className="button button--secondary" to={`/ordenes-compra/${orden.idOrdenCompra}/editar`}>Editar borrador</Link>}
        {administrador && orden.estado === 'BORRADOR' && <button className="button button--primary" type="button" disabled={busy || requiereConsulta} onClick={() => ejecutar('aprobar')}>Aprobar orden</button>}
        {administrador && orden.estado === 'APROBADA' && orden.cantidadPendienteTotal > 0 && <>
          <Link className="button button--primary" to={`/ordenes-compra/${orden.idOrdenCompra}/recepcion`}>Registrar recepción</Link>
          <button className="button button--secondary" type="button" disabled={busy || requiereConsulta} onClick={() => setAccion('cerrar')}>Cerrar manualmente</button>
        </>}
        {administrador && ['BORRADOR', 'APROBADA', 'CERRADA'].includes(orden.estado) && <button className="button button--secondary" type="button" disabled={busy || requiereConsulta} onClick={() => setAccion('anular')}>Anular orden</button>}
      </div>
      {accion && <form className="orden-motivo-form" onSubmit={event => { event.preventDefault(); ejecutar(accion); }}>
        <div className="form-field"><label htmlFor="orden-motivo">{accion === 'cerrar' ? 'Motivo del cierre manual' : 'Motivo de anulación'}</label>
          <textarea id="orden-motivo" maxLength={255} rows={3} value={motivo} onChange={event => setMotivo(event.target.value)} required />
        </div>
        <div className="catalogo-form__actions"><button className="button button--secondary" type="button" disabled={busy} onClick={() => { setAccion(''); setMotivo(''); }}>Cancelar</button>
          <button className="button button--primary" type="submit" disabled={busy || requiereConsulta}>{busy ? 'Guardando…' : accion === 'cerrar' ? 'Confirmar cierre' : 'Confirmar anulación'}</button>
        </div>
      </form>}
    </section>
    <section className="catalogo-panel" aria-label="Líneas y cantidades de la orden">
      <div className="catalogo-toolbar"><div><h3>Medicamentos solicitados</h3><p>{orden.cantidadPendienteTotal} unidades pendientes en total</p></div></div>
      <div className="catalogo-table-wrap"><table className="compra-table orden-table">
        <thead><tr><th>Medicamento</th><th>Pedido</th><th>Recibido</th><th>Pendiente</th><th>Sugerencia actual</th></tr></thead>
        <tbody>{orden.detalles.map(detalle => <tr key={detalle.idDetalleOrdenCompra}>
          <td>{detalle.medicamento.codigoMedicamento} · {detalle.medicamento.nombreComercial}<small>{detalle.medicamento.presentacion} · {detalle.medicamento.unidadInventario}</small></td>
          <td className="compra-number">{detalle.cantidadPedida}</td><td className="compra-number">{detalle.cantidadRecibida}</td>
          <td className="compra-number">{detalle.cantidadPendiente}</td>
          <td className="compra-number">{detalle.cantidadSugerida} <small>stock vendible: {detalle.stockVendible}</small></td>
        </tr>)}</tbody>
      </table></div>
    </section>
    <section className="catalogo-panel" aria-label="Compras vinculadas">
      <div className="catalogo-toolbar"><div><h3>Compras vinculadas</h3><p>{orden.comprasVinculadas.length} recepciones registradas</p></div></div>
      {orden.comprasVinculadas.length ? <ul className="orden-compras-vinculadas">{orden.comprasVinculadas.map(compra =>
        <li key={compra.idCompra}><Link to={`/compras/${compra.idCompra}`}>Compra #{compra.idCompra}</Link>
          <span>{compra.fechaCompra} · {compra.estadoOperacion}</span></li>)}</ul>
        : <p className="catalogo-note">Todavía no hay recepciones vinculadas.</p>}
    </section>
  </div>;
};
