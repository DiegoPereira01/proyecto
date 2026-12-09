import { cantidad, costoDecimal, horaCivil } from '../../../utils/presentacion.js';

export const MedicamentosSinMovimientoTable = ({ detalle }) => <div className="catalogo-table-wrap"
  tabIndex={0} role="region" aria-label="Medicamentos sin movimiento">
  <table className="catalogo-table reporte-sin-movimiento-table">
    <caption className="visually-hidden">Medicamentos con existencias físicas sin ventas confirmadas en el período</caption>
    <thead><tr>{['Medicamento', 'Existencias físicas', 'Fecha de última venta', 'Valor inmovilizado'].map(label =>
      <th key={label} scope="col" className={['Existencias físicas', 'Valor inmovilizado'].includes(label) ? 'reporte-number' : undefined}>{label}</th>)}</tr></thead>
    <tbody>{detalle.map(medicamento => <tr key={medicamento.idMedicamento}>
      <td>{medicamento.codigoMedicamento} · {medicamento.nombreComercial}</td>
      <td className="reporte-number">{cantidad(medicamento.existencias)}</td>
      <td>{medicamento.fechaUltimaVenta ? horaCivil(medicamento.fechaUltimaVenta) : 'Sin ventas confirmadas'}</td>
      <td className="reporte-number">{costoDecimal(medicamento.valorInmovilizado)}</td>
    </tr>)}</tbody>
  </table>
</div>;
