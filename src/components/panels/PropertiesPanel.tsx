import React from 'react';
import { useDocumentStore } from '../../store/documentStore';

export const PropertiesPanel: React.FC = () => {
  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );

  if (!activeDoc) return null;
  const activeLayer = activeDoc.layers.find((l) => l.id === activeDoc.activeLayerId);

  return (
    <div className="p-3 space-y-4 overflow-y-auto h-full text-[11px]">
      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold text-[#ececef] pb-1 border-b border-[#34343c]">
          Dokument
        </h3>
        <div className="grid grid-cols-2 gap-y-1.5 text-[#a1a1aa]">
          <span>Name</span>
          <span className="text-[#ececef] text-right truncate">{activeDoc.name}</span>
          <span>Abmessungen</span>
          <span className="font-mono-tabular text-[#ececef] text-right">
            {activeDoc.width} × {activeDoc.height} px
          </span>
          <span>Auflösung</span>
          <span className="font-mono-tabular text-[#ececef] text-right">{activeDoc.dpi} DPI</span>
          <span>Farbmodus</span>
          <span className="text-[#ececef] text-right">
            RGB / {activeDoc.bitDepth}-Bit
          </span>
          <span>Farbprofil</span>
          <span className="text-[#ececef] text-right">{activeDoc.colorProfile}</span>
        </div>
      </section>

      {activeLayer && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold text-[#ececef] pb-1 border-b border-[#34343c]">
            Aktive Ebene
          </h3>
          <div className="grid grid-cols-2 gap-y-1.5 text-[#a1a1aa]">
            <span>Bezeichnung</span>
            <span className="text-[#ececef] text-right truncate">{activeLayer.name}</span>
            <span>Typ</span>
            <span className="text-[#ececef] text-right capitalize">{activeLayer.type}</span>
            <span>Position X / Y</span>
            <span className="font-mono-tabular text-[#ececef] text-right">
              {Math.round(activeLayer.transform.x)} / {Math.round(activeLayer.transform.y)} px
            </span>
            <span>Skalierung</span>
            <span className="font-mono-tabular text-[#ececef] text-right">
              {Math.round(activeLayer.transform.scaleX * 100)}% ×{' '}
              {Math.round(activeLayer.transform.scaleY * 100)}%
            </span>
            <span>Rotation</span>
            <span className="font-mono-tabular text-[#ececef] text-right">
              {activeLayer.transform.rotationDeg}°
            </span>
            <span>Mischmodus</span>
            <span className="text-[#ececef] text-right">{activeLayer.blendMode}</span>
          </div>
        </section>
      )}
    </div>
  );
};
