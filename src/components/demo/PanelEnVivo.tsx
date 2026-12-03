// Indicadores del día que el servidor mantiene al instante (clubs/{club}/kpis/live).
import React from 'react';
import type { LiveKpis } from '../../types/demo';
import { duracion, pesos } from '../../lib/explicarDecision';

const Tile: React.FC<{ value: string; label: string; note?: string; testId?: string }> = ({ value, label, note, testId }) => (
  <div className="rounded-xl bg-mist px-4 py-3.5" data-testid={testId}>
    <p className="font-display text-[28px] font-bold leading-tight text-ink">{value}</p>
    <p className="text-sm text-muted">{label}</p>
    {note && <p className="mt-0.5 text-xs font-semibold text-ok">{note}</p>}
  </div>
);

export const PanelEnVivo: React.FC<{ kpis: LiveKpis | null }> = ({ kpis }) => {
  if (!kpis) return <p className="text-sm text-muted">Todavía no hay indicadores para hoy. Aparecen cuando el agente o el reloj corren por primera vez.</p>;
  const effectiveness = kpis.invitesSent ? Math.round((kpis.invitesWon / kpis.invitesSent) * 100) : 0;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile testId="kpi-ocupacion" value={`${kpis.occupancyPct} %`} label="Ocupación de hoy" note={`Semana: ${kpis.occupancyPctWeek} %`} />
      <Tile
        testId="kpi-recuperado"
        value={pesos(kpis.recoveredAmountToday + (kpis.recoveredAmountPendingToday ?? 0))}
        label="Recuperado hoy"
        note={kpis.recoveredAmountPendingToday ? `${pesos(kpis.recoveredAmountPendingToday)} en turnos que faltan jugar · mes ${pesos(kpis.recoveredAmountMonth)}` : `Mes: ${pesos(kpis.recoveredAmountMonth)}`}
      />
      <Tile testId="kpi-partidos" value={String(kpis.matchesGeneratedToday)} label="Partidos generados hoy" note={`${kpis.agentDecisionsToday} decisiones del agente`} />
      <Tile
        testId="kpi-efectividad"
        value={`${effectiveness} %`}
        label="Efectividad de los avisos"
        note={`${kpis.invitesWon} de ${kpis.invitesSent} se sumaron${kpis.medianSecondsToFill ? ` · se llena en ${duracion(kpis.medianSecondsToFill)}` : ''}`}
      />
    </div>
  );
};
