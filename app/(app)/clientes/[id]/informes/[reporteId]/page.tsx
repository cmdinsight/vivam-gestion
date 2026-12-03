"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import InformeDiarioDocumento, { type InformeDiario } from "@/components/InformeDiarioDocumento";

// Informe diario en formato documento, para guardar como PDF y enviar a la familia.
export default function InformeDiarioPdfPage() {
  const { id, reporteId } = useParams<{ id: string; reporteId: string }>();
  const [informe, setInforme] = useState<InformeDiario | null | undefined>(undefined);

  useEffect(() => {
    fetch(`/api/reportes-diarios/${reporteId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setInforme)
      .catch(() => setInforme(null));
  }, [reporteId]);

  if (informe === undefined) return <p className="text-navy/60">Cargando…</p>;
  if (!informe) return <p className="text-navy/60">No se encontró el informe.</p>;
  return <InformeDiarioDocumento informe={informe} volverHref={`/clientes/${id}/historia`} />;
}
