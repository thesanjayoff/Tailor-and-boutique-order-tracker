import { useMemo } from 'react';
import { BarChart3, Camera, Download, Printer } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { computeOutstandingTotalPaise, formatPaise, isPaymentType } from '../modules/ledger';
import { exportOrdersToExcel } from '../lib/export';
import { stripImageMetadata } from '../lib/crypto';
import { checkImageForFaces } from '../lib/face-check';
import { todayYmd, uid } from '../lib/utils';
import { Badge, Button, Card } from './ui';

export function ReportsView() {
  const { state, showToast } = useApp();
  const activeOrders = useMemo(() => state.orders.filter((o) => !o.deletedAt), [state.orders]);
  const monthPrefix = todayYmd().slice(0, 7);

  const deliveredCount = activeOrders.filter((o) => o.stageId === 'delivered').length;
  const monthRevenuePaise = useMemo(
    () =>
      state.ledger
        .filter((e) => e.createdAt.startsWith(monthPrefix) && isPaymentType(e.type))
        .reduce((s, e) => s + e.amountPaise, 0),
    [state.ledger, monthPrefix]
  );
  const outstandingPaise = useMemo(() => computeOutstandingTotalPaise(state.ledger), [state.ledger]);

  const byGarment = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of activeOrders) {
      for (const g of o.garments) {
        map.set(g.garmentTemplateId, (map.get(g.garmentTemplateId) ?? 0) + g.quantity);
      }
    }
    return state.garmentTemplates.map((tpl) => ({
      name: state.locale === 'ta' ? tpl.nameTa : tpl.nameEn,
      count: map.get(tpl.id) ?? 0,
    }));
  }, [activeOrders, state.garmentTemplates, state.locale]);

  const workerOutput = useMemo(() => {
    return state.workers.map((w) => ({
      name: state.locale === 'ta' ? w.nameTa : w.name,
      assigned: activeOrders.filter((o) => o.assignedWorkerId === w.id).length,
      delivered: activeOrders.filter((o) => o.assignedWorkerId === w.id && o.stageId === 'delivered').length,
      pieces: state.pieceRates.filter((p) => p.workerId === w.id).reduce((s, p) => s + p.quantity, 0),
    }));
  }, [state.workers, activeOrders, state.pieceRates, state.locale]);

  const repeatCustomerCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of activeOrders) counts.set(o.customerId, (counts.get(o.customerId) ?? 0) + 1);
    return Array.from(counts.values()).filter((n) => n >= 2).length;
  }, [activeOrders]);

  const busiestDays = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of activeOrders) counts.set(o.deliveryDate, (counts.get(o.deliveryDate) ?? 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [activeOrders]);

  const maxGarment = Math.max(1, ...byGarment.map((x) => x.count));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Reports &amp; Exports</h1>
          <p className="text-xs text-muted">No customer rankings or shaming views — operational clarity only.</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              exportOrdersToExcel(state);
              showToast('Excel workbook exported');
            }}
          >
            <Download className="w-4 h-4" /> Excel (.xlsx)
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="w-4 h-4" /> PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card><div className="text-xs text-muted">Total Orders</div><div className="text-2xl font-bold tabular-nums">{activeOrders.length}</div></Card>
        <Card><div className="text-xs text-muted">Delivered</div><div className="text-2xl font-bold tabular-nums text-sage">{deliveredCount}</div></Card>
        <Card><div className="text-xs text-muted">Month Collected</div><div className="text-2xl font-bold tabular-nums">{formatPaise(monthRevenuePaise)}</div></Card>
        <Card><div className="text-xs text-muted">Repeat Customers</div><div className="text-2xl font-bold tabular-nums">{repeatCustomerCount}</div></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <h2 className="font-bold text-ink flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-zari" />
            Garments by Type
          </h2>
          <div className="space-y-2.5">
            {byGarment.map((g) => (
              <div key={g.name} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span>{g.name}</span>
                  <span className="tabular-nums font-bold">{g.count} pcs</span>
                </div>
                <div className="h-2.5 rounded-full bg-hairline overflow-hidden">
                  <div className="h-full bg-zari rounded-full" style={{ width: `${Math.round((g.count / maxGarment) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-bold text-ink">Worker Output Summary</h2>
          <div className="space-y-2 text-sm">
            {workerOutput.map((w) => (
              <div key={w.name} className="flex items-center justify-between p-2.5 rounded-xl bg-parchment border border-hairline">
                <span className="font-semibold text-ink">{w.name}</span>
                <span className="text-xs text-muted tabular-nums">
                  {w.delivered}/{w.assigned} delivered · {w.pieces} piece entries
                </span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-hairline">
            <div className="text-xs font-semibold text-muted mb-1.5">Busiest Delivery Dates</div>
            <div className="flex flex-wrap gap-1.5">
              {busiestDays.map(([dt, cnt]) => (
                <Badge key={dt} color="#B47B2B">{dt}: {cnt}</Badge>
              ))}
            </div>
          </div>
          <div className="text-xs text-muted">Outstanding Total (private): <strong className="tabular-nums text-zari">{formatPaise(outstandingPaise)}</strong></div>
        </Card>
      </div>
    </div>
  );
}

export function GalleryView() {
  const { state, addPhoto, togglePhotoGalleryConsent, showToast } = useApp();
  const galleryPhotos = state.photos.filter((p) => p.kind === 'gallery' || p.galleryApproved);

  const handleUpload = async (file: File) => {
    try {
      const stripped = await stripImageMetadata(file, 1024, 0.78);
      const faceCheck = await checkImageForFaces(stripped.dataUrl);
      if (faceCheck.possibleFaceDetected) {
        showToast(state.locale === 'ta' ? faceCheck.messageTa : faceCheck.messageEn);
        return;
      }
      addPhoto({
        id: uid('ph'),
        dataUrl: stripped.dataUrl,
        kind: 'gallery',
        label: 'Past work sample (customer consent confirmed)',
        galleryApproved: true,
        sha256: stripped.sha256,
        createdAt: new Date().toISOString(),
      });
      showToast('Design photo added (EXIF stripped, no customer name shown)');
    } catch {
      showToast('Failed to add photo');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Design &amp; Garment Gallery</h1>
          <p className="text-xs text-muted">
            Past work photos shown with customer permission only. Zero customer names, faces, or bodies displayed.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-4 min-h-[48px] rounded-xl bg-zari text-white text-sm font-medium cursor-pointer shadow-soft hover:bg-zari-dark">
          <Camera className="w-4 h-4" />
          Add Garment Photo
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUpload(f);
            }}
          />
        </label>
      </div>

      {galleryPhotos.length === 0 ? (
        <Card className="text-center py-12 text-muted space-y-2">
          <Camera className="w-8 h-8 mx-auto opacity-45" />
          <p className="text-sm font-medium">No gallery photos yet.</p>
          <p className="text-xs">Upload finished blouse/salwar/embroidery photos after getting the customer&apos;s permission.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {galleryPhotos.map((p) => (
            <Card key={p.id} className="p-2 space-y-2">
              <img src={p.dataUrl} alt={p.label ?? 'Garment design'} className="w-full h-44 object-cover rounded-xl" />
              <div className="flex items-center justify-between px-1">
                <span className="text-xs text-muted truncate">{p.label ?? 'Sample Work'}</span>
                <button
                  type="button"
                  onClick={() => togglePhotoGalleryConsent(p.id, !p.galleryApproved)}
                  className="text-xs font-semibold text-red-700"
                >
                  Hide
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
