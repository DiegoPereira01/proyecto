import { CatalogoState } from '../../../components/CatalogoState.jsx';
import { FeedbackMessage } from '../../../components/FeedbackMessage.jsx';
import { Pagination } from '../../../components/Pagination.jsx';
import { useReporteConsulta } from '../hooks/useReporteConsulta.js';
import { getReporteMedicamentosSinMovimiento } from '../services/reporte.service.js';
import { MedicamentosSinMovimientoTable } from '../components/MedicamentosSinMovimientoResultado.jsx';
import '../styles/reportes.css';

export const MedicamentosSinMovimientoPage = () => {
  const { aplicada, consulta, borrador, errorLocal, cambiarBorrador,
    cambiarConsulta, buscar, limpiar, restringir } = useReporteConsulta(
    'medicamentosSinMovimiento', getReporteMedicamentosSinMovimiento);
  const restringida = consulta.status === 401 || consulta.status === 403;
  const paginacion = consulta.paginacion;
  const fueraDeRango = paginacion && paginacion.pagina > Math.max(1, paginacion.totalPaginas);
  const resultado = consulta.data;
  const cambiarFecha = campo => event => cambiarBorrador({
    ...borrador, modalidad: 'periodo', [campo]: event.target.value
  });

  return <div className="catalogo-page reporte-sin-movimiento-page">
    <header className="page-heading"><div>
      <h2>Medicamentos sin movimiento</h2>
      <p>Identifica medicamentos con existencias físicas y sin ventas confirmadas durante el período seleccionado.</p>
    </div></header>
    <section className="catalogo-panel" aria-label="Consulta de medicamentos sin movimiento">
      <form className="reporte-filters" aria-label="Filtros de medicamentos sin movimiento"
        onSubmit={event => { event.preventDefault(); if (!consulta.loading && !restringida) buscar(); }} noValidate>
        <fieldset disabled={consulta.loading || restringida}>
          <legend>Período por aplicar</legend>
          <p className="reporte-filters__label">Rango inclusivo de fechas de venta</p>
          <div className="reporte-filters__fields">
            <div className="form-field"><label htmlFor="sin-movimiento-desde">Desde</label>
              <input id="sin-movimiento-desde" type="date" min="1000-01-01" max="9999-12-31"
                value={borrador.desde || ''} onChange={cambiarFecha('desde')} /></div>
            <div className="form-field"><label htmlFor="sin-movimiento-hasta">Hasta</label>
              <input id="sin-movimiento-hasta" type="date" min="1000-01-01" max="9999-12-31"
                value={borrador.hasta || ''} onChange={cambiarFecha('hasta')} /></div>
          </div>
          <p className="form-field__help">Ambas fechas están incluidas. Editar no cambia el resultado: pulsa Buscar para aplicar el período.</p>
          <div className="reporte-filters__actions">
            <button type="submit" className="button button--primary">Buscar</button>
            <button type="button" className="button button--secondary" onClick={limpiar}>Limpiar</button>
          </div>
        </fieldset>
      </form>
      <FeedbackMessage message={errorLocal || aplicada.error} />
      <div className="catalogo-toolbar"><div><h3>Resultados</h3>
        <p role="status" aria-live="polite">{consulta.loading ? 'Consultando medicamentos…'
          : aplicada.error || consulta.error ? 'Consulta no disponible'
            : !aplicada.habilitada ? 'Sin período aplicado'
              : `${resultado?.detalle.length || 0} de ${paginacion?.total ?? 0} medicamentos`}</p>
      </div><button className="button button--secondary" type="button" onClick={consulta.retry}
        disabled={!aplicada.habilitada || consulta.loading || restringida}>Actualizar</button></div>
      <p className="catalogo-note">Se suman existencias físicas mayores a cero, incluso vencidas o de medicamentos inactivos. El valor inmovilizado usa el costo promedio vigente de cada existencia. Esta consulta solo clasifica y muestra; no modifica existencias, costos ni movimientos.</p>
      <div aria-busy={consulta.loading}>
        {aplicada.error ? <CatalogoState icon="report" title="Revisa el período"
          message="Corrige la URL o selecciona fechas nuevas y pulsa Buscar. Limpiar retira los filtros." />
          : !aplicada.habilitada ? <CatalogoState icon="report" title="Selecciona un período"
            message="Elige las fechas Desde y Hasta y pulsa Buscar. No se consulta sin un rango." />
            : consulta.loading ? <CatalogoState loading message="Cargando medicamentos…" />
              : consulta.error ? <CatalogoState icon="report"
                title={consulta.status === 401 ? 'Sesión no válida' : consulta.status === 403
                  ? 'Acceso no autorizado' : 'No fue posible consultar los medicamentos'}
                message={consulta.error} onRetry={restringida ? undefined : consulta.retry}>
                {consulta.status === 401 && <a className="button button--primary" href="/login">Ir al inicio de sesión</a>}
              </CatalogoState>
                : resultado && (fueraDeRango ? <CatalogoState icon="report" title="Esta página no tiene resultados"
                  message="La página solicitada supera las páginas disponibles."><button type="button"
                    className="button button--secondary"
                    onClick={() => cambiarConsulta({ ...aplicada.filtros, pagina: '1' })}>Volver a la primera página</button>
                </CatalogoState> : resultado.detalle.length
                  ? <MedicamentosSinMovimientoTable detalle={resultado.detalle} />
                  : <CatalogoState icon="report" title="Sin coincidencias"
                    message="No hay medicamentos con existencias sin ventas confirmadas en el período aplicado." />)}
      </div>
      {aplicada.habilitada && <Pagination id="reporte-sin-movimiento" nombre="Medicamentos"
        filtros={aplicada.filtros} paginacion={paginacion}
        disabled={consulta.loading || restringida || !!consulta.error}
        onPage={pagina => cambiarConsulta({ ...aplicada.filtros, pagina: String(pagina) })}
        onLimit={limite => cambiarConsulta({ ...aplicada.filtros, limite, pagina: '1' })} />}
    </section>
  </div>;
};
