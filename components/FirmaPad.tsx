"use client";

import { useEffect, useRef, useState } from "react";

// Cargar la firma de un profesional: se dibuja con el dedo / Pencil / mouse
// en el recuadro, o se sube una foto o escaneo. Devuelve un PNG (data URL)
// con fondo transparente si se dibujó.

const ANCHO = 600;
const ALTO = 200;

export default function FirmaPad({
  actual,
  onGuardar,
  onBorrar,
}: {
  actual: string | null;
  onGuardar: (dataUrl: string) => Promise<void> | void;
  onBorrar: () => Promise<void> | void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const [vacio, setVacio] = useState(true);
  const [guardando, setGuardando] = useState(false);

  function ctx() {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    g.lineWidth = 2.6;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#1B2A4E";
    return g;
  }

  function limpiar() {
    const c = canvas.current;
    if (!c) return;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setVacio(true);
  }

  useEffect(limpiar, []);

  function punto(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * ANCHO, y: ((e.clientY - r.top) / r.height) * ALTO };
  }

  function bajar(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    canvas.current!.setPointerCapture(e.pointerId);
    dibujando.current = true;
    const { x, y } = punto(e);
    const g = ctx();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 0.1, y + 0.1);
    g.stroke();
    setVacio(false);
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const { x, y } = punto(e);
    const g = ctx();
    g.lineTo(x, y);
    g.stroke();
  }

  function subir() {
    dibujando.current = false;
  }

  // Foto o escaneo: se achica a 600 px de ancho como máximo y se pasa a PNG.
  function desdeArchivo(file: File) {
    const lector = new FileReader();
    lector.onload = () => {
      const img = new Image();
      img.onload = () => {
        const escala = Math.min(1, ANCHO / img.width, ALTO / img.height);
        const w = img.width * escala;
        const h = img.height * escala;
        limpiar();
        canvas.current!.getContext("2d")!.drawImage(img, (ANCHO - w) / 2, (ALTO - h) / 2, w, h);
        setVacio(false);
      };
      img.src = String(lector.result);
    };
    lector.readAsDataURL(file);
  }

  async function guardar() {
    if (vacio || !canvas.current) return;
    setGuardando(true);
    try {
      await onGuardar(canvas.current.toDataURL("image/png"));
      limpiar();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-3">
      {actual && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border border-navy/10 bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={actual} alt="Firma guardada" className="h-16 w-auto" />
          </div>
          <span className="text-sm text-teal">Firma guardada: sale en los documentos.</span>
          <button type="button" className="text-red-500 hover:underline text-xs" onClick={() => onBorrar()}>
            Quitar firma
          </button>
        </div>
      )}
      <p className="text-sm text-navy/70">
        {actual ? "Para cambiarla, firmá" : "Firmá"} en el recuadro con el dedo o el lápiz, o subí una foto de tu firma
        sobre papel blanco.
      </p>
      <canvas
        ref={canvas}
        width={ANCHO}
        height={ALTO}
        className="w-full max-w-[600px] aspect-[3/1] rounded-lg border-2 border-dashed border-navy/25 bg-white touch-none cursor-crosshair"
        onPointerDown={bajar}
        onPointerMove={mover}
        onPointerUp={subir}
        onPointerLeave={subir}
        onPointerCancel={subir}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary text-sm" disabled={vacio || guardando} onClick={guardar}>
          {guardando ? "Guardando…" : "Guardar firma"}
        </button>
        <button type="button" className="btn-ghost text-sm" onClick={limpiar}>
          Borrar y volver a firmar
        </button>
        <label className="btn-ghost text-sm cursor-pointer">
          Subir foto de la firma
          <input
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && desdeArchivo(e.target.files[0])}
          />
        </label>
      </div>
    </div>
  );
}
