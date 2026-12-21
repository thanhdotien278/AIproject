import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  Building2,
  CheckCircle2,
  Clock3,
  Download,
  Globe,
  Maximize2,
  Minimize2,
  UserCheck,
  UserX,
} from 'lucide-react';
import '../public/js/rank-normalization.js';
import '../public/js/academic-selection.js';

const DEFAULT_SOCKET_TRANSPORTS = ['websocket'];
const DEFAULT_QR_TTL_SECONDS = 30;
const DEFAULT_QR_REFRESH_MS = DEFAULT_QR_TTL_SECONDS * 1000;

const emptyStats = Object.freeze({
  totalRegisteredFromParticipants: 0,
  expectedParticipants: 0,
  maxAttendees: 0,
  totalParticipants: 0,
  totalSource: 'manual',
  checkedInCount: 0,
  notCheckedInCount: 0,
  checkedInPercent: 0,
  notCheckedInPercent: 0,
  internalCount: 0,
  externalCount: 0,
  lunchCount: 0,
  dinnerCount: 0,
  transportCount: 0,
  hocVienCount: 0,
  donViNgoaiCount: 0,
  recentCheckIns: [],
});

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizeStats(payload) {
  if (!payload) return emptyStats;
  const source = payload.stats && typeof payload.stats === 'object' ? payload.stats : payload;
  const totalParticipants = toNumber(source.totalParticipants);
  const expectedParticipants = toNumber(source.expectedParticipants);
  const checkedInCount = toNumber(source.checkedInCount);
  const notCheckedInCount = source.notCheckedInCount === undefined
    ? Math.max(expectedParticipants - checkedInCount, 0)
    : Math.max(toNumber(source.notCheckedInCount), 0);
  const internalCount = toNumber(source.internalCount ?? source.hocVienCount);
  const externalCount = source.externalCount === undefined && source.donViNgoaiCount === undefined
    ? Math.max(checkedInCount - internalCount, 0)
    : toNumber(source.externalCount ?? source.donViNgoaiCount);
  return {
    totalRegisteredFromParticipants: toNumber(source.totalRegisteredFromParticipants),
    expectedParticipants,
    maxAttendees: toNumber(source.maxAttendees),
    totalParticipants,
    totalSource: source.totalSource === 'participants' ? 'participants' : 'manual',
    checkedInCount,
    notCheckedInCount,
    checkedInPercent: toNumber(source.checkedInPercent) || percent(checkedInCount, expectedParticipants),
    notCheckedInPercent: toNumber(source.notCheckedInPercent) || percent(notCheckedInCount, expectedParticipants),
    internalCount,
    externalCount,
    lunchCount: toNumber(source.lunchCount),
    dinnerCount: toNumber(source.dinnerCount),
    transportCount: toNumber(source.transportCount),
    hocVienCount: internalCount,
    donViNgoaiCount: externalCount,
    recentCheckIns: Array.isArray(source.recentCheckIns) ? source.recentCheckIns : [],
  };
}

function percent(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function formatNumber(value) {
  return Math.round(toNumber(value)).toLocaleString('vi-VN');
}

function formatClock(date) {
  if (!date) return '--:--';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

function formatShortTime(value) {
  if (!value) return '--:--';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '--:--';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

function formatHeaderDate(date = new Date()) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `Học viện Quân y · Ngày ${dd} tháng ${mm} năm ${yyyy}`;
}

function foldSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function displayText(value, fallback = '—') {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

function formatRecentParticipantName(participant) {
  const rankHelper = globalThis.__rankNormalization;
  const academicHelper = globalThis.__academicSelection;
  if (rankHelper?.formatParticipantDisplayName) {
    return rankHelper.formatParticipantDisplayName(participant, {
      formatAcademic: academicHelper?.formatAcademicSelection,
    });
  }
  return [participant?.rank, participant?.academic, participant?.fullName || participant?.name]
    .map(value => (value === undefined || value === null ? '' : String(value).trim()))
    .filter(Boolean)
    .join(' ') || '—';
}

function getQrRefreshDelayMs(data) {
  const expiresAt = toNumber(data?.expiresAt);
  const openAt = toNumber(data?.openAt);
  const serverNow = toNumber(data?.serverNow);
  if (serverNow > 0) {
    if (expiresAt > 0) return Math.max(expiresAt - serverNow, 0);
    if (data?.state === 'not_available_yet' && openAt > 0) return Math.max(openAt - serverNow, 0);
  }

  const rotationTtlSeconds = toNumber(data?.rotationTtlSeconds);
  if (rotationTtlSeconds > 0) return rotationTtlSeconds * 1000;
  const ttlSeconds = toNumber(data?.ttlSeconds);
  if (ttlSeconds > 0) return ttlSeconds * 1000;
  const ttlMs = toNumber(data?.ttlMs);
  if (ttlMs > 0) return ttlMs;
  return DEFAULT_QR_REFRESH_MS;
}

function getQrStateMessage(data) {
  if (data?.state === 'window_closed') return 'Đã hết thời gian đăng ký';
  if (data?.state === 'not_available_yet') return 'Chưa đến thời gian mở QR Check-in';
  return data?.message || 'Chưa có QR code';
}

function StatCard({ label, value, percentText, Icon, accent }) {
  return (
    <div className="min-h-[96px] rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_10px_28px_rgba(15,23,42,0.06)]">
      <div className="flex items-start gap-3">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent}`}>
          <Icon className="h-5 w-5 text-white" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-600">{label}</p>
          <p className="mt-1 text-2xl font-bold leading-none tracking-tight text-slate-950">{formatNumber(value)}</p>
          <p className="mt-2 text-xs text-slate-500">{percentText}</p>
        </div>
      </div>
    </div>
  );
}

function Card({ title, aside, children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_10px_28px_rgba(15,23,42,0.05)] ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-base font-bold text-slate-950">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function ProgressRow({ label, count, total, colorClass }) {
  const pct = percent(count, total);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-bold text-slate-950">
          {formatNumber(count)} <span className="font-semibold text-slate-500">({pct}%)</span>
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${colorClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ServiceProgressCard({ stats, total, className = '' }) {
  return (
    <Card
      title="Tỷ lệ đăng ký dịch vụ"
      aside={<span className="text-xs font-medium text-slate-500">trên số đã ghi nhận</span>}
      className={`h-full ${className}`}
    >
      <div className="space-y-4">
        <ProgressRow label="Ăn trưa" count={stats.lunchCount} total={total} colorClass="bg-gradient-to-r from-amber-400 to-orange-500" />
        <ProgressRow label="Ăn tối" count={stats.dinnerCount} total={total} colorClass="bg-gradient-to-r from-violet-400 to-fuchsia-500" />
        <ProgressRow label="Xe đưa đón" count={stats.transportCount} total={total} colorClass="bg-gradient-to-r from-emerald-400 to-green-500" />
      </div>
    </Card>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 shadow-lg">
      {label ? <div className="font-semibold">{label}</div> : null}
      {payload.map(item => (
        <div key={`${item.dataKey}-${item.name}`} className="mt-1 flex justify-between gap-6">
          <span className="text-slate-600">{item.name || item.dataKey}</span>
          <span className="font-bold">{formatNumber(item.value)}</span>
        </div>
      ))}
    </div>
  );
}

function InternalExternalDonut({ stats, total, className = '' }) {
  const internalPct = percent(stats.internalCount, total);
  const externalPct = percent(stats.externalCount, total);
  const data = [
    { name: 'Nội bộ', value: stats.internalCount, color: '#22c55e' },
    { name: 'Bên ngoài', value: stats.externalCount, color: '#60a5fa' },
  ];

  return (
    <Card title="Khách trong và ngoài Học viện" className={`h-full ${className}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(96px,0.8fr)] items-center gap-2">
        <div className="relative h-32 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip content={<ChartTooltip />} />
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={35} outerRadius={54} paddingAngle={3} stroke="white" strokeWidth={3}>
                {data.map(entry => <Cell key={entry.name} fill={entry.color} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-sm font-semibold text-slate-500">Tổng</div>
            <div className="text-2xl font-bold text-slate-950">{formatNumber(total)}</div>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <div className="text-slate-600">Nội bộ</div>
            <div className="mt-1 text-xl font-bold leading-none text-slate-950">{formatNumber(stats.internalCount)}</div>
            <div className="mt-1 text-xs font-semibold text-emerald-600">{internalPct}%</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <div className="text-slate-600">Bên ngoài</div>
            <div className="mt-1 text-xl font-bold leading-none text-slate-950">{formatNumber(stats.externalCount)}</div>
            <div className="mt-1 text-xs font-semibold text-sky-600">{externalPct}%</div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function CheckInQrCard({
  qr,
  countdown,
  showCountdown,
  onToggleCountdown,
  onToggleZoom,
  onDownload,
  className = '',
}) {
  const hasQr = qr?.state === 'available' && qr?.qrCodeDataUrl;

  return (
    <section className={`rounded-2xl border border-blue-400 bg-white p-4 shadow-[0_12px_32px_rgba(37,99,235,0.10)] ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-blue-600">QR Check-in</span>
        <button
          type="button"
          onClick={onToggleZoom}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          Phóng to
        </button>
      </div>

      <div className="mt-3 flex justify-center">
        <div className="rounded-2xl border-4 border-blue-500 bg-white p-2">
          {hasQr ? (
            <img src={qr.qrCodeDataUrl} alt="QR code check-in tham dự hội nghị" className="h-[188px] w-[188px] object-contain sm:h-[200px] sm:w-[200px]" />
          ) : (
            <div className="flex h-[188px] w-[188px] items-center justify-center rounded-xl bg-slate-100 px-4 text-center text-sm font-semibold text-slate-600 sm:h-[200px] sm:w-[200px]">
              {getQrStateMessage(qr)}
            </div>
          )}
        </div>
      </div>

      {hasQr ? (
        <>
          <div className="mt-2.5 flex justify-center">
            <button
              type="button"
              onClick={onToggleCountdown}
              aria-label="Ẩn/hiện thời gian đếm ngược QR"
              title={showCountdown ? 'Bấm để ẩn thời gian đếm ngược' : 'Bấm để hiện thời gian đếm ngược'}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-sm font-bold text-blue-600 transition hover:bg-blue-50"
            >
              <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {showCountdown ? (
                <span>
                  QR hết hạn sau: <span className="font-mono">{String(Math.max(countdown, 0)).padStart(2, '0')}s</span>
                </span>
              ) : null}
            </button>
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Tải QR code
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

function ZoomedQrPanel({ qr, countdown, showCountdown, onToggleCountdown, onToggleZoom }) {
  const hasQr = qr?.state === 'available' && qr?.qrCodeDataUrl;

  return (
    <section className="flex flex-col gap-5 rounded-2xl border-2 border-blue-500 bg-white p-5 shadow-[0_18px_45px_rgba(37,99,235,0.14)] sm:p-6 md:flex-row md:items-stretch lg:col-span-2">
      <div className="flex flex-col justify-between gap-5 md:w-[200px] md:shrink-0 md:border-r md:border-slate-200 md:pr-5 xl:w-[220px]">
        <div className="space-y-4">
          <h2 className="text-xl font-extrabold leading-snug text-slate-950">Quét mã để check-in tham dự</h2>
          {hasQr ? (
            <button
              type="button"
              onClick={onToggleCountdown}
              aria-label="Ẩn/hiện thời gian đếm ngược QR"
              title={showCountdown ? 'Bấm để ẩn thời gian đếm ngược' : 'Bấm để hiện thời gian đếm ngược'}
              className="inline-flex w-fit flex-col items-start rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-left transition hover:bg-blue-100/70"
            >
              <span className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
                <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showCountdown ? <span>QR hết hạn sau:</span> : null}
              </span>
              {showCountdown ? (
                <span className="mt-1 font-mono text-2xl font-extrabold text-blue-700">
                  {String(Math.max(countdown, 0)).padStart(2, '0')}s
                </span>
              ) : null}
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onToggleZoom}
          title="Thu gọn (Esc)"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800"
        >
          <Minimize2 className="h-4 w-4" aria-hidden="true" />
          Thu gọn
        </button>
      </div>

      <div className="flex flex-1 min-w-0 items-center justify-center">
        <div className="w-full max-w-[544px] rounded-3xl border-[6px] border-blue-500 bg-white p-3 shadow-inner">
          {hasQr ? (
            <img
              src={qr.qrCodeDataUrl}
              alt="QR code check-in tham dự hội nghị phóng to"
              className="aspect-square w-full max-w-[520px] object-contain"
              style={{ imageRendering: 'pixelated' }}
            />
          ) : (
            <div className="flex aspect-square w-full max-w-[520px] items-center justify-center rounded-2xl bg-slate-100 px-6 text-center text-base font-semibold text-slate-600">
              {getQrStateMessage(qr)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function QuickSummaryCard({ stats, lastUpdatedAt, className = '' }) {
  return (
    <Card title="Tổng quan nhanh" aside={<Clock3 className="h-5 w-5 text-slate-400" aria-hidden="true" />} className={className}>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-slate-600">Số dự kiến</dt>
          <dd className="mt-1 font-bold text-slate-950">{formatNumber(stats.expectedParticipants)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600">Đã check-in</dt>
          <dd className="mt-1 font-bold text-emerald-600">{formatNumber(stats.checkedInCount)} ({stats.checkedInPercent}%)</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600">Chưa check-in</dt>
          <dd className="mt-1 font-bold text-orange-600">{formatNumber(stats.notCheckedInCount)} ({stats.notCheckedInPercent}%)</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600">Cập nhật cuối</dt>
          <dd className="mt-1 font-bold text-slate-950">{formatClock(lastUpdatedAt)}</dd>
        </div>
      </dl>
    </Card>
  );
}

function RecentCheckInsTable({
  rows,
  allRows,
  showAll,
  allLoading,
  allError,
  searchQuery,
  typeFilter,
  onToggleShowAll,
  onSearchChange,
  onTypeFilterChange,
}) {
  const sourceRows = showAll ? allRows : rows;
  const filteredRows = useMemo(() => {
    if (!showAll) return sourceRows;
    const q = foldSearchText(searchQuery);
    return sourceRows.filter(row => {
      if (typeFilter !== 'all' && row.type !== typeFilter) return false;
      if (!q) return true;
      const haystack = foldSearchText(`${formatRecentParticipantName(row)} ${row.position || ''} ${row.workunit || row.workUnit || ''}`);
      return haystack.includes(q);
    });
  }, [searchQuery, showAll, sourceRows, typeFilter]);

  const title = showAll ? `Tất cả đại biểu đã đăng ký (${allRows.length})` : '5 lượt check-in gần nhất';

  return (
    <Card
      title={title}
      aside={(
        <button
          type="button"
          onClick={onToggleShowAll}
          className="rounded-lg border border-blue-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-blue-600 transition hover:bg-blue-50"
        >
          {showAll ? 'Thu gọn' : 'Xem tất cả'}
        </button>
      )}
    >
      {showAll ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={e => onSearchChange(e.target.value)}
              placeholder="Tìm theo họ tên, chức vụ, đơn vị..."
              className="w-64 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              {[
                { value: 'all', label: 'Tất cả' },
                { value: 'Nội bộ', label: 'Nội bộ' },
                { value: 'Khách ngoài Học viện', label: 'Khách ngoài' },
              ].map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onTypeFilterChange(option.value)}
                  className={`rounded-md px-2.5 py-1 transition ${typeFilter === option.value ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            Hiển thị {filteredRows.length} / {allRows.length} đại biểu
          </span>
        </div>
      ) : null}

      {showAll && allError ? (
        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
          {allError}
        </div>
      ) : null}

      {showAll && allLoading ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
          Đang tải danh sách đại biểu...
        </div>
      ) : filteredRows.length ? (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-12 py-2.5 pr-3">TT</th>
                  <th className="whitespace-nowrap py-2.5 pr-4">Thời gian</th>
                  <th className="py-2.5 pr-4">Họ tên</th>
                  <th className="py-2.5 pr-4">Chức vụ</th>
                  <th className="py-2.5 pr-4">Đơn vị</th>
                  <th className="py-2.5">Đại biểu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map(row => (
                  <tr key={row.id || `${row.fullName}-${row.time}`} className="align-middle hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3">
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                      <span className="sr-only">Đã ghi nhận</span>
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-600">{formatShortTime(row.time)}</td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">{formatRecentParticipantName(row)}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{displayText(row.position)}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{displayText(row.workunit || row.workUnit)}</td>
                    <td className="py-2.5">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${row.type === 'Nội bộ' ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'}`}>
                        {displayText(row.type)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {filteredRows.map(row => (
              <div key={row.id || `${row.fullName}-${row.time}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{formatRecentParticipantName(row)}</div>
                    <div className="mt-1 text-xs text-slate-500">{formatShortTime(row.time)} · {displayText(row.position)}</div>
                    <div className="mt-0.5 text-xs text-slate-600">{displayText(row.workunit || row.workUnit)}</div>
                    <div className="mt-2">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-xs font-bold ${row.type === 'Nội bộ' ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'}`}>
                        {displayText(row.type)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-500">
          {showAll ? 'Không tìm thấy đại biểu phù hợp.' : 'Chưa có lượt check-in cho hội nghị này.'}
        </div>
      )}
    </Card>
  );
}

export default function RealTimeConferenceAnalyticsDashboard({
  apiBaseUrl = '',
  socketUrl,
  socketPath = '/socket.io',
  socketTransports = DEFAULT_SOCKET_TRANSPORTS,
  defaultConferenceCode = 'all',
  title = 'Real-time Conference Dashboard',
  className = '',
}) {
  const [conferences, setConferences] = useState([]);
  const [conferenceCode, setConferenceCode] = useState(defaultConferenceCode);
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [qr, setQr] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [countdown, setCountdown] = useState(DEFAULT_QR_TTL_SECONDS);
  const [isQrZoomed, setIsQrZoomed] = useState(false);
  const [showQrCountdown, setShowQrCountdown] = useState(true);
  const [showAllParticipants, setShowAllParticipants] = useState(false);
  const [allParticipants, setAllParticipants] = useState([]);
  const [allLoading, setAllLoading] = useState(false);
  const [allError, setAllError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const socketRef = useRef(null);
  const qrRequestRef = useRef(0);

  const expectedParticipants = stats.expectedParticipants;
  const checkedInCount = stats.checkedInCount;
  const notCheckedInCount = stats.notCheckedInCount;
  const checkedInPct = stats.checkedInPercent;
  const notCheckedInPct = stats.notCheckedInPercent;
  const internalPct = percent(stats.internalCount, checkedInCount);
  const externalPct = percent(stats.externalCount, checkedInCount);
  const overExpected = expectedParticipants > 0 && checkedInCount > expectedParticipants;

  const conferenceOptions = useMemo(() => [{ code: 'all', name: 'Tất cả hội nghị', isActive: false }].concat(conferences), [conferences]);
  const selectedConferenceName = useMemo(() => {
    const found = conferenceOptions.find(c => c.code === conferenceCode);
    return found?.name || 'Tất cả hội nghị';
  }, [conferenceOptions, conferenceCode]);

  const fetchStats = useCallback(async code => {
    const res = await fetch(`${apiBaseUrl}/api/stats?conferenceCode=${encodeURIComponent(code)}`, {
      headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data?.success) throw new Error(data?.message || 'Failed to load stats');
    return normalizeStats(data);
  }, [apiBaseUrl]);

  const refreshStats = useCallback(async ({ spin = false } = {}) => {
    try {
      if (spin) setLoading(true);
      setError('');
      const fresh = await fetchStats(conferenceCode);
      setStats(fresh);
      setLastUpdatedAt(new Date());
    } catch (e) {
      setError(e?.message || 'Failed to refresh');
    } finally {
      if (spin) setLoading(false);
    }
  }, [conferenceCode, fetchStats]);

  const fetchQr = useCallback(async code => {
    const requestId = qrRequestRef.current + 1;
    qrRequestRef.current = requestId;
    if (!code || code === 'all') {
      setQr({
        state: 'not_selected',
        qrCodeDataUrl: '',
        message: 'Chọn hội nghị để hiển thị QR Check-in',
      });
      setCountdown(0);
      return;
    }

    setQrLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/attendance-qr?code=${encodeURIComponent(code)}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (qrRequestRef.current !== requestId) return;
      if (!res.ok || !data?.success) {
        setQr({
          state: data?.state || 'error',
          qrCodeDataUrl: '',
          message: data?.message || 'Failed to load QR code',
        });
        setCountdown(0);
        return;
      }

      const refreshDelayMs = getQrRefreshDelayMs(data);
      const expiresAtMs = data.state === 'available' ? Date.now() + refreshDelayMs : null;
      const refreshAtMs = data.state === 'not_available_yet' ? Date.now() + refreshDelayMs : null;
      setQr({
        state: data.state || 'available',
        qrCodeDataUrl: data.state === 'available' ? data.qrCodeDataUrl || data.qrUrl || '' : '',
        expiresAtMs,
        refreshAtMs,
        message: getQrStateMessage(data),
      });
      setCountdown(expiresAtMs ? Math.max(Math.ceil((expiresAtMs - Date.now()) / 1000), 0) : 0);
    } catch {
      if (qrRequestRef.current === requestId) {
        setQr({
          state: 'error',
          qrCodeDataUrl: '',
          message: 'Không thể tải QR Check-in',
        });
        setCountdown(0);
      }
    } finally {
      if (qrRequestRef.current === requestId) setQrLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/api/conferences`, { headers: { Accept: 'application/json' } });
        const data = await res.json();
        if (!res.ok || !data?.success) throw new Error(data?.message || 'Failed to load conferences');
        if (!cancelled) {
          const loadedConferences = Array.isArray(data.conferences) ? data.conferences : [];
          setConferences(loadedConferences);
          const activeConference = loadedConferences.find(c => c.isActive);
          if (activeConference?.code) {
            setConferenceCode(current => (current === 'all' ? activeConference.code : current));
          }
        }
      } catch (e) {
        if (!cancelled) setError(e?.message || 'Failed to load conferences');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl]);

  useEffect(() => {
    refreshStats({ spin: true });
    fetchQr(conferenceCode);
  }, [conferenceCode, fetchQr, refreshStats]);

  useEffect(() => {
    const expiresAtMs = qr?.expiresAtMs;
    if (qr?.state !== 'available' || !expiresAtMs) return undefined;
    const timer = window.setInterval(() => {
      const remaining = Math.max(Math.ceil((expiresAtMs - Date.now()) / 1000), 0);
      setCountdown(remaining);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [qr?.expiresAtMs, qr?.state]);

  useEffect(() => {
    const refreshAtMs = qr?.refreshAtMs || qr?.expiresAtMs;
    if (!refreshAtMs || qr?.state === 'window_closed') return undefined;
    const timer = window.setTimeout(() => fetchQr(conferenceCode), Math.max(refreshAtMs - Date.now(), 0));
    return () => window.clearTimeout(timer);
  }, [conferenceCode, fetchQr, qr?.expiresAtMs, qr?.refreshAtMs, qr?.state]);

  useEffect(() => {
    const socket = io(socketUrl ?? (apiBaseUrl || undefined), {
      path: socketPath,
      transports: socketTransports,
      timeout: 8000,
      reconnection: true,
      reconnectionAttempts: 8,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;

    const onStatsUpdated = payload => {
      const code = payload?.conferenceCode;
      if (conferenceCode !== 'all' && code && code !== conferenceCode) return;
      if (conferenceCode === 'all' && code && code !== 'all') {
        refreshStats();
        return;
      }
      if (!payload?.stats && typeof payload?.checkedInCount === 'undefined') {
        refreshStats();
        return;
      }
      setStats(normalizeStats(payload));
      setLastUpdatedAt(new Date());
    };

    socket.on('connect', () => {
      setRealtimeConnected(true);
      setError('');
    });
    socket.on('disconnect', () => setRealtimeConnected(false));
    socket.on('connect_error', err => {
      setRealtimeConnected(false);
      setError(err?.message ? `Không thể kết nối realtime: ${err.message}` : 'Không thể kết nối realtime');
    });
    socket.on('statsUpdated', onStatsUpdated);

    return () => {
      socket.off('statsUpdated', onStatsUpdated);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [apiBaseUrl, conferenceCode, refreshStats, socketPath, socketTransports, socketUrl]);

  const fetchAllParticipants = useCallback(async code => {
    setAllLoading(true);
    setAllError('');
    try {
      const res = await fetch(`${apiBaseUrl}/api/participants?conferenceCode=${encodeURIComponent(code || 'all')}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || 'Không thể tải danh sách đại biểu');
      setAllParticipants(Array.isArray(data.participants) ? data.participants : []);
    } catch (e) {
      setAllError(e?.message || 'Không thể tải danh sách đại biểu');
    } finally {
      setAllLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    if (!showAllParticipants) return;
    fetchAllParticipants(conferenceCode);
  }, [conferenceCode, fetchAllParticipants, showAllParticipants]);

  useEffect(() => {
    if (!isQrZoomed) return undefined;
    const onKeyDown = event => {
      if (event.key === 'Escape') setIsQrZoomed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isQrZoomed]);

  useEffect(() => {
    if (realtimeConnected) return undefined;
    const timer = window.setInterval(() => refreshStats(), 30000);
    return () => window.clearInterval(timer);
  }, [realtimeConnected, refreshStats]);

  const handleToggleZoom = () => setIsQrZoomed(current => !current);
  const handleToggleCountdown = () => setShowQrCountdown(current => !current);
  const handleToggleShowAll = () => setShowAllParticipants(current => !current);

  const handleDownloadQr = () => {
    if (!qr?.qrCodeDataUrl) return;
    const link = document.createElement('a');
    link.href = qr.qrCodeDataUrl;
    link.download = `attendance-qr-${conferenceCode}.png`;
    link.click();
  };

  return (
    <section className={`relative overflow-hidden rounded-[22px] border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-blue-50 p-4 shadow-[0_20px_55px_rgba(15,23,42,0.08)] sm:p-7 ${className}`}>
      <header className="space-y-2.5 border-b border-slate-200/80 pb-4">
        <h1 className="pt-1 text-center text-xl font-extrabold tracking-tight text-slate-950 sm:text-3xl lg:text-4xl">
          {selectedConferenceName}
        </h1>

        <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
          <div className="hidden sm:block" aria-hidden="true" />
          <p className="text-center text-base font-bold text-slate-700 sm:text-xl">
            {formatHeaderDate()}
          </p>
          <div
            className={`inline-flex items-center gap-2 justify-self-center rounded-xl border px-3 py-1.5 text-xs font-bold sm:justify-self-end sm:text-sm ${realtimeConnected ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${realtimeConnected ? 'bg-emerald-500' : 'bg-rose-500'}`} aria-hidden="true" />
            Realtime
          </div>
        </div>
      </header>

      {error ? (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}. Dashboard vẫn hiển thị dữ liệu gần nhất; hãy kiểm tra kết nối.
        </div>
      ) : null}

      {isQrZoomed ? (
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-stretch">
          <ZoomedQrPanel
            qr={qr}
            countdown={countdown}
            showCountdown={showQrCountdown}
            onToggleCountdown={handleToggleCountdown}
            onToggleZoom={handleToggleZoom}
          />

          <aside className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Đã check-in</p>
                <p className="mt-1 text-2xl font-extrabold text-orange-600">{formatNumber(checkedInCount)}</p>
                <p className="mt-0.5 text-xs text-slate-500">{checkedInPct}% dự kiến</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Chưa check-in</p>
                <p className="mt-1 text-2xl font-extrabold text-rose-600">{formatNumber(notCheckedInCount)}</p>
                <p className="mt-0.5 text-xs text-slate-500">{notCheckedInPct}% còn lại</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Nội bộ</p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-600">{formatNumber(stats.internalCount)}</p>
                <p className="mt-0.5 text-xs font-semibold text-emerald-700">{internalPct}%</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Bên ngoài</p>
                <p className="mt-1 text-2xl font-extrabold text-sky-600">{formatNumber(stats.externalCount)}</p>
                <p className="mt-0.5 text-xs font-semibold text-sky-700">{externalPct}%</p>
              </div>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-slate-950">Tỷ lệ đăng ký dịch vụ</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between font-semibold">
                    <span className="text-slate-700">Ăn trưa</span>
                    <span>{formatNumber(stats.lunchCount)} <span className="text-slate-500">({percent(stats.lunchCount, checkedInCount)}%)</span></span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${percent(stats.lunchCount, checkedInCount)}%` }} /></div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between font-semibold">
                    <span className="text-slate-700">Ăn tối</span>
                    <span>{formatNumber(stats.dinnerCount)} <span className="text-slate-500">({percent(stats.dinnerCount, checkedInCount)}%)</span></span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${percent(stats.dinnerCount, checkedInCount)}%` }} /></div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between font-semibold">
                    <span className="text-slate-700">Xe đưa đón</span>
                    <span>{formatNumber(stats.transportCount)} <span className="text-slate-500">({percent(stats.transportCount, checkedInCount)}%)</span></span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent(stats.transportCount, checkedInCount)}%` }} /></div>
                </div>
              </div>
            </section>

            <section className="flex-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-slate-950">Tổng quan nhanh</h3>
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Số dự kiến</dt>
                  <dd className="font-bold text-slate-950">{formatNumber(stats.expectedParticipants)}</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Đã check-in</dt>
                  <dd className="font-bold text-emerald-600">{formatNumber(stats.checkedInCount)} ({stats.checkedInPercent}%)</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Chưa check-in</dt>
                  <dd className="font-bold text-orange-600">{formatNumber(stats.notCheckedInCount)} ({stats.notCheckedInPercent}%)</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Cập nhật cuối</dt>
                  <dd className="font-bold text-slate-950">{formatClock(lastUpdatedAt)}</dd>
                </div>
              </dl>
            </section>
          </aside>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(300px,340px)] xl:items-stretch">
          <div className="flex flex-col gap-4">
            <StatCard label="Đã check-in" value={checkedInCount} percentText={`${checkedInPct}% trên số dự kiến`} Icon={UserCheck} accent="bg-gradient-to-br from-orange-400 to-orange-600" />
            <StatCard label="Nội bộ (Học viện)" value={stats.internalCount} percentText={`${internalPct}% trên số đã check-in`} Icon={Building2} accent="bg-gradient-to-br from-emerald-500 to-teal-600" />
            <ServiceProgressCard stats={stats} total={checkedInCount} className="flex-1" />
          </div>

          <div className="flex flex-col gap-4">
            <StatCard label="Chưa check-in" value={notCheckedInCount} percentText={`${notCheckedInPct}% còn lại${overExpected ? ' · Vượt dự kiến' : ''}`} Icon={UserX} accent="bg-gradient-to-br from-violet-500 to-fuchsia-600" />
            <StatCard label="Khách ngoài Học viện" value={stats.externalCount} percentText={`${externalPct}% trên số đã check-in`} Icon={Globe} accent="bg-gradient-to-br from-sky-500 to-indigo-600" />
            <InternalExternalDonut stats={stats} total={checkedInCount} className="flex-1" />
          </div>

          <aside className="flex flex-col gap-4">
            <CheckInQrCard
              qr={qr}
              countdown={countdown}
              showCountdown={showQrCountdown}
              onToggleCountdown={handleToggleCountdown}
              onToggleZoom={handleToggleZoom}
              onDownload={handleDownloadQr}
            />
            <QuickSummaryCard stats={stats} lastUpdatedAt={lastUpdatedAt} className="flex-1" />
          </aside>
        </div>
      )}

      <div className="mt-4">
        <RecentCheckInsTable
          rows={stats.recentCheckIns}
          allRows={allParticipants}
          showAll={showAllParticipants}
          allLoading={allLoading}
          allError={allError}
          searchQuery={searchQuery}
          typeFilter={typeFilter}
          onToggleShowAll={handleToggleShowAll}
          onSearchChange={setSearchQuery}
          onTypeFilterChange={setTypeFilter}
        />
      </div>

      <div className="sr-only" aria-live="polite">Dashboard realtime event statsUpdated</div>
    </section>
  );
}
