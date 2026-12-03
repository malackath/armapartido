// "Decisiones de la IA": cada cosa que hizo el agente, con su explicación y los números que la respaldan.
import React, { useState } from 'react';
import type { AgentDecision } from '../../types/demo';
import { cuando, rangoCategorias } from '../../lib/explicarDecision';
import { formatCategory, formatMinutes, getTodayISO } from '../../lib/padelUtils';

const OUTCOME: Record<AgentDecision['outcome'], { label: string; cls: string }> = {
  pending: { label: 'Buscando', cls: 'bg-fu-fill text-ink' },
  filled: { label: 'Completo', cls: 'bg-ok-bg text-ok' },
  unfilled: { label: 'Sin completar', cls: 'bg-wait-bg text-wait' },
  taken: { label: 'Reservaron antes', cls: 'bg-busy text-ink' },
  skipped: { label: 'No abrió', cls: 'bg-busy text-muted' },
};

export const ActorChip: React.FC<{ kind: 'agent' | 'human' | 'virtual' | 'system' | 'you' }> = ({ kind }) => {
  const map = {
    agent: ['Agente', 'bg-[#cdf3f5] text-brand'],
    you: ['Vos', 'bg-ok-bg text-ok'],
    human: ['Jugador', 'bg-ok-bg text-ok'],
    virtual: ['Virtual', 'bg-[#ede4ff] text-[#6d28d9]'],
    system: ['Sistema', 'bg-busy text-ink'],
  } as const;
  const [label, cls] = map[kind];
  return <span className={`inline-block w-[84px] shrink-0 rounded-md px-2 py-0.5 text-center text-xs font-bold tracking-wide uppercase ${cls}`}>{label}</span>;
};

export const DecisionDetalle: React.FC<{ d: AgentDecision; youUid?: string; onClose?: () => void }> = ({ d, youUid, onClose }) => {
  const today = getTodayISO();
  const inside = d.candidates.filter((c) => !c.excludedBecause);
  const out = d.candidates.filter((c) => c.excludedBecause);
  const MOT: Record<string, string> = { busy: 'ya juega', availability: 'no puede a esa hora', cap: 'tope de avisos', avoid: 'prefiero no', blocked: 'bloqueado', category: 'categoría', gender: 'modalidad', quiet: 'silencio' };
  return (
    <div className="rounded-2xl border border-line bg-white p-5" data-testid="decision-detalle">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">Por qué lo hizo</p>
          <h3 className="font-display text-lg font-bold text-ink">
            {d.slot.courtName}, {cuando(d.slot.date, today)} {formatMinutes(d.slot.startMinute)}
          </h3>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-muted hover:text-ink">
            Cerrar
          </button>
        )}
      </div>
      <p className="mt-3 text-[15px] leading-relaxed text-ink" data-testid="decision-explicacion">{d.explanation}</p>
      {inside.length > 0 && (
        <>
          <p className="mt-4 text-xs font-semibold tracking-wider text-muted uppercase">
            Candidatos en orden ({d.candidateCount}{d.window ? ` · ${rangoCategorias(d.window.minCategory, d.window.maxCategory)}` : ''})
          </p>
          <ol className="mt-2 grid gap-1 sm:grid-cols-2">
            {inside.slice(0, 16).map((c, i) => (
              <li key={c.uid} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${d.chosenUids.includes(c.uid) ? 'bg-mist' : ''}`}>
                <span className="w-5 text-right text-xs text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{c.name}{youUid === c.uid ? ' (vos)' : ''}</span>
                {c.virtual && <span className="rounded bg-[#ede4ff] px-1.5 text-[10px] font-bold text-[#6d28d9] uppercase">Virtual</span>}
                <span className="text-xs text-muted">{formatCategory(c.category)}</span>
                {c.parts.diasSinJugar !== undefined && <span className="w-14 text-right text-xs text-muted">{c.parts.diasSinJugar} días</span>}
              </li>
            ))}
          </ol>
          <p className="mt-1 text-xs text-muted">Sombreados: a los que avisó en la primera tanda.</p>
        </>
      )}
      {out.length > 0 && (
        <>
          <p className="mt-4 text-xs font-semibold tracking-wider text-muted uppercase">No los avisó</p>
          <p className="mt-1 text-sm text-ink">
            {out.slice(0, 12).map((c) => `${c.name} (${MOT[c.excludedBecause!] ?? c.excludedBecause})`).join(' · ')}
            {out.length > 12 ? ` y ${out.length - 12} más` : ''}
          </p>
        </>
      )}
      {d.actions.length > 0 && (
        <>
          <p className="mt-4 text-xs font-semibold tracking-wider text-muted uppercase">Qué pasó</p>
          <ul className="mt-2 space-y-1.5">
            {d.actions.map((a, i) => (
              <li key={i} className="flex items-center gap-3 text-sm">
                <span className="w-16 shrink-0 text-xs text-muted tabular-nums">{new Date(a.at).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</span>
                <ActorChip kind={a.actor.uid && a.actor.uid === youUid ? 'you' : a.actor.kind} />
                <span>
                  {a.what === 'seat_won' ? `${a.actor.name} se sumó${a.detail ? ` ${a.detail}` : ''}` : a.what === 'declined' ? `${a.actor.name} no puede${a.detail ? ` (${a.detail})` : ''}` : a.what === 'search_opened' ? `Abrió la búsqueda${a.detail ? ` (${a.detail})` : ''}` : a.detail ?? a.what}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export const DecisionesIA: React.FC<{ decisions: AgentDecision[]; youUid?: string }> = ({ decisions, youUid }) => {
  const [open, setOpen] = useState<string | null>(null);
  const today = getTodayISO();
  if (!decisions.length) return <p className="text-sm text-muted">Todavía no hay decisiones. El agente revisa los turnos libres cada minuto.</p>;
  const sel = decisions.find((d) => d.id === open);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <ul className="space-y-2" data-testid="decisiones-lista">
        {decisions.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              onClick={() => setOpen(d.id)}
              className={`w-full cursor-pointer rounded-xl border px-4 py-3 text-left ${open === d.id ? 'border-brand bg-mist' : 'border-line bg-white hover:border-brand-3'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  {d.slot.courtName} · {cuando(d.slot.date, today)} {formatMinutes(d.slot.startMinute)}
                </span>
                <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${OUTCOME[d.outcome].cls}`}>{OUTCOME[d.outcome].label}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{d.explanation}</p>
            </button>
          </li>
        ))}
      </ul>
      <div className="lg:sticky lg:top-28 lg:self-start">
        {sel ? <DecisionDetalle d={sel} youUid={youUid} onClose={() => setOpen(null)} /> : <p className="rounded-2xl border border-dashed border-line p-6 text-sm text-muted">Tocá una decisión para ver por qué la tomó.</p>}
      </div>
    </div>
  );
};
