import { HINGE_NOTE, type HardwareRow } from '../../domain/hardware'

/** Satın alma için hırdavat tablosu. */
export function HardwareTable({ rows, showModules = true }: { rows: HardwareRow[]; showModules?: boolean }) {
  if (rows.length === 0) return <p className="muted">Bu dolapta hırdavat yok.</p>
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Malzeme</th>
              <th>Ölçü</th>
              <th>Adet</th>
              {showModules && <th>Nerede</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.name}|${r.size ?? ''}`}>
                <td>{r.name}</td>
                <td className="num">{r.size ?? ''}</td>
                <td className="num">
                  {r.qty} {r.unit}
                </td>
                {showModules && <td className="muted">{r.modules.join(', ')}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.some((r) => r.name === 'Menteşe') && <p className="muted">{HINGE_NOTE}</p>}
    </>
  )
}
