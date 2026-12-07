import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppIcon } from '../../../components/AppIcon.jsx';
import { CatalogoState } from '../../../components/CatalogoState.jsx';
import { useConsulta } from '../../../hooks/useConsulta.js';
import { getApiErrorMessage } from '../../../utils/apiError.js';
import { getMedicamentos } from '../../medicamentos/services/medicamento.service.js';
import { getProveedoresLaboratorios } from '../../proveedores/services/proveedor-laboratorio.service.js';
import { CompraError } from '../components/CompraError.jsx';
import { CompraForm } from '../components/CompraForm.jsx';
import { createCompra, getCompras } from '../services/compra.service.js';
import { getOrdenCompra } from '../services/orden-compra.service.js';
import '../styles/compras.css';

const consultarOpciones = async (idOrdenCompra) => {
  const [medicamentos, proveedores, respuestaOrden] = await Promise.all([
    getMedicamentos(), getProveedoresLaboratorios(),
    idOrdenCompra ? getOrdenCompra(idOrdenCompra) : Promise.resolve(null)
  ]);
  return { data: { medicamentos, proveedores, ordenCompra: respuestaOrden?.data || null } };
};
const mensajeError = (error) => error.response?.status === 401 ? 'Tu sesión ya no es válida. Inicia sesión nuevamente.'
  : error.response?.status === 403 ? 'No tienes autorización para registrar compras.'
    : error.response?.status >= 500 ? 'No fue posible confirmar el registro. Consulta tu compra por clave antes de reintentar.' : getApiErrorMessage(error);

export const CompraFormPage = () => {
  const navigate = useNavigate();
  const { idOrdenCompra } = useParams();
  const opciones = useConsulta(consultarOpciones,
    idOrdenCompra ? `orden-${idOrdenCompra}` : 'catalogo-compras', idOrdenCompra);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState();
  const [lookup, setLookup] = useState({});
  // El ref evita dos envíos antes de que React pinte el estado busy.
  const inFlight = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const guardar = async (data, { pagarAhora = false } = {}) => {
    if (!data || inFlight.current) return;
    inFlight.current = true; setSubmitting(true); setAttempted(true); setError(''); setStatus(undefined); setLookup({});
    try {
      const response = await createCompra(data);
      if (!active.current) return;
      navigate(`/compras/${response.data.idCompra}`, { replace: true, state: { compraRegistrada: true, pagarAhora } });
    } catch (failure) { if (active.current) { setError(mensajeError(failure)); setStatus(failure.response?.status); } }
    finally { inFlight.current = false; if (active.current) setSubmitting(false); }
  };
  const consultarClave = async (claveOperacion) => {
    if (inFlight.current) return;
    inFlight.current = true; setLookup({ loading: true });
    try { const response = await getCompras({ claveOperacion }); if (active.current) setLookup({ data: response.data }); }
    catch (failure) { if (active.current) setLookup({ error: mensajeError(failure), status: failure.response?.status }); }
    finally { inFlight.current = false; }
  };
  const elegibles = opciones.data?.ordenCompra
    ? opciones.data.ordenCompra.estado === 'APROBADA' && opciones.data.ordenCompra.detalles.some(d => d.cantidadPendiente > 0)
    : opciones.data?.medicamentos.some((m) => m.estado && opciones.data.proveedores.some((p) => p.estado && p.idProveedorLaboratorio === m.idProveedorLaboratorio));
  const ordenCompra = opciones.data?.ordenCompra;
  const volver = () => navigate(ordenCompra ? `/ordenes-compra/${ordenCompra.idOrdenCompra}` : '/compras');
  return <div className="catalogo-page compras-page compra-nueva-page">
    <Link className="back-link" to={ordenCompra ? `/ordenes-compra/${ordenCompra.idOrdenCompra}` : '/compras'}><AppIcon name="arrowLeft" size={17} />{ordenCompra ? 'Volver a la orden' : 'Volver a Compras'}</Link>
    <header className="page-heading"><div><h2>{ordenCompra ? `Recibir orden #${ordenCompra.idOrdenCompra}` : 'Registrar compra'}</h2><p>{ordenCompra ? 'La recepción se registrará mediante CU25 y actualizará el pendiente de la orden de forma atómica.' : 'Registra una adquisición y las unidades recibidas de un único proveedor o laboratorio.'}</p></div></header>
    <section className="catalogo-panel" aria-label={ordenCompra ? 'Recepción de orden de compra' : 'Registro de compra'} aria-busy={opciones.loading}>
      {opciones.loading ? <CatalogoState loading message="Cargando medicamentos y proveedores…" /> : opciones.error ? <CompraError consulta={opciones} /> : !elegibles ? <CatalogoState title={ordenCompra ? 'Orden no disponible para recepción' : 'No hay medicamentos disponibles para recepción'} message={ordenCompra ? 'La orden debe estar aprobada y tener cantidades pendientes.' : 'Necesitas medicamentos activos relacionados con un proveedor o laboratorio activo.'} onRetry={opciones.retry} /> : <CompraForm medicamentos={opciones.data.medicamentos} proveedores={opciones.data.proveedores} ordenCompra={ordenCompra} submitting={submitting} attempted={attempted} apiError={error} status={status} lookup={lookup} onLookup={consultarClave} onSubmit={guardar} onCancel={volver} />}
    </section>
  </div>;
};
