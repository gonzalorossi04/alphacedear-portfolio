// src/components/common/SkeletonLoaders.tsx
import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse bg-slate-200/70 rounded-xl ${className}`} />
);

export const ChartSkeleton: React.FC<{ heightClass?: string }> = ({ heightClass = 'h-72' }) => (
  <div className={`w-full flex flex-col justify-between gap-3 ${heightClass}`}>
    <div className="flex items-center justify-between gap-4">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-4 w-20" />
    </div>
    <Skeleton className="flex-1 w-full rounded-xl" />
    <div className="flex items-center justify-between gap-4">
      <Skeleton className="h-3 w-16" />
      <Skeleton className="h-3 w-16" />
      <Skeleton className="h-3 w-16" />
      <Skeleton className="h-3 w-16" />
    </div>
  </div>
);

export const PortfolioSkeleton: React.FC = () => (
  <div className="space-y-6 font-sans">
    {/* Barra superior */}
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] px-4 py-3">
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-28" />
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-36" />
      </div>
    </div>

    {/* 5 Tarjetas KPI */}
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className={`rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 space-y-3 ${
            i === 0 ? 'col-span-2 lg:col-span-1' : ''
          }`}
        >
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </div>

    {/* Gráficos Bento (60% / 40%) */}
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
      <div className="lg:col-span-3 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
      <div className="lg:col-span-2 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-8 w-36" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    </div>

    {/* Tabla de Posiciones */}
    <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-6 space-y-3">
      <div className="flex items-center justify-between mb-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-5 w-24" />
      </div>
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 py-2.5 border-t border-[#E6E9EF]">
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-full" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <Skeleton className="h-5 w-20 hidden sm:block" />
          <Skeleton className="h-5 w-24 hidden md:block" />
          <Skeleton className="h-6 w-24" />
        </div>
      ))}
    </div>
  </div>
);

export const ScreenerSkeleton: React.FC = () => (
  <div className="space-y-6 font-sans">
    {/* 6 Tarjetas de Mercados Globales (Estilo Yahoo Finance) */}
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="bg-[#F7F8FA] border border-[#D8DEE6] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3 w-10" />
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-4 w-14" />
            </div>
            <Skeleton className="h-8 w-16 rounded-lg" />
          </div>
        </div>
      ))}
    </div>

    {/* Tarjeta Institucional Fear & Greed Index */}
    <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      <div className="lg:col-span-5 flex flex-col items-center space-y-3">
        <Skeleton className="h-40 w-64 rounded-t-full" />
        <Skeleton className="h-6 w-36" />
      </div>
      <div className="lg:col-span-7 space-y-3">
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-4 w-full" />
        <div className="grid grid-cols-3 gap-3 pt-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    </div>

    {/* Catálogo de Tesis de Inversión */}
    <div className="space-y-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-11 w-11 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-3.5 w-44" />
              </div>
            </div>
            <Skeleton className="h-12 w-36 rounded-xl" />
          </div>
          <Skeleton className="h-16 w-full" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const DeepDiveSkeleton: React.FC = () => (
  <div className="space-y-6 font-sans">
    {/* Buscador */}
    <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
      <Skeleton className="h-11 w-full lg:w-96" />
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3.5 w-24" />
        </div>
      </div>
    </div>

    {/* 4 KPI Cards */}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 space-y-3">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>

    {/* Gráfico TradingView 500px */}
    <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4">
      <Skeleton className="h-[500px] w-full rounded-xl" />
    </div>

    {/* Paneles inferiores */}
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-6 space-y-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-6 space-y-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  </div>
);

export const FinanceSkeleton: React.FC = () => (
  <div className="space-y-6 font-sans">
    {/* Barra superior */}
    <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-3.5 w-64" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-36" />
      </div>
    </div>

    {/* 4 KPI Cards */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 space-y-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>

    {/* 2 Paneles Gráficos */}
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
      <div className="lg:col-span-3 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 space-y-4">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-64 w-full" />
      </div>
      <div className="lg:col-span-2 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 space-y-4">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>

    {/* Filas de Movimientos */}
    <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 space-y-3">
      <Skeleton className="h-5 w-44 mb-2" />
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 py-2.5 border-t border-[#E6E9EF]">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </div>
  </div>
);
