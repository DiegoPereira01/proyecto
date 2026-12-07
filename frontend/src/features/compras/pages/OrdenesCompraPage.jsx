import { Link } from 'react-router-dom';
import { CatalogoState } from '../../../components/CatalogoState.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useConsulta } from '../../../hooks/useConsulta.js';
import { ROLES } from '../../../constants/roles.js';
import { getOrdenesCompra } from '../services/orden-compra.service.js';
import '../styles/compras.css';

const cargarOrdenes = async () => ({ data: await getOrdenesCompra() });

export const OrdenesCompraPage = () => {
  const { usuario } = useAuth();
  const consulta = useConsulta(cargarOrdenes, 'ordenes-compra');
  return <div className="catalogo-page compras-page">
    <header className="page-heading"><div><h2>Órdenes de compra</h2><p>Prepara pedidos, revisa sus recepciones y consulta cantidades pendientes.</p></div>
      {usuario.idRol === ROLES.REGENTE && <Link className="button button--primary" to="/ordenes-compra/nueva">Crear borrador</Link>}
    </header>
    <section className="catalogo-panel" aria-label="Listado de órdenes de compra" aria-busy={consulta.loading}>
      <div className="catalogo-toolbar"><div><h3>Órdenes registradas</h3><p role="status" aria-live="polite">{consulta.loading ? 'Consultando órdenes…' : `${consulta.data?.length || 0} órdenes`}</p></div>
        <button className="button button--secondary" type="button" onClick={consulta.retry} disabled={consulta.loading}>Actualizar</button>
      </div>
      {consulta.loading ? <CatalogoState loading message="Cargando órdenes…" />
        : consulta.error ? <CatalogoState title="Consulta no disponible" message={consulta.error} onRetry={consulta.retry} />
          : consulta.data?.length ? <div className="catalogo-table-wrap"><table className="compra-table orden-table">
            <thead><tr><th>Orden</th><th>Proveedor</th><th>Creada</th><th>Estado</th><th>Detalles</th><th>Pendiente</th></tr></thead>
            <tbody>{consulta.data.map(orden => <tr key={orden.idOrdenCompra}>
              <td><Link className="compra-link" to={`/ordenes-compra/${orden.idOrdenCompra}`}>#{orden.idOrdenCompra}</Link></td>
              <td>{orden.proveedorLaboratorio?.nombre || `Proveedor #${orden.idProveedorLaboratorio}`}</td>
              <td>{orden.fechaCreacion || '—'}</td>
              <td><span className={`compra-estado orden-estado orden-estado--${orden.estado.toLowerCase()}`}>{orden.estado}</span></td>
              <td>{orden.detalles.length}</td><td className="compra-number">{orden.cantidadPendienteTotal}</td>
            </tr>)}</tbody>
          </table></div> : <CatalogoState title="No hay órdenes registradas" message="Los borradores y pedidos aprobados aparecerán aquí." />}
    </section>
  </div>;
};
