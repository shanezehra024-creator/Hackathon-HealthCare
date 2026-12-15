"use client";

import { useState, type ReactNode } from "react";
import {
  Calendar,
  Menu,
  Stethoscope,
  X,
} from "lucide-react";
import { LogoutButton } from "./LogoutButton";

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  onClick?: () => void;
}

export function getInitials(name: string): string {
  return name
    .replace(/^Dr\.\s+/i, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function AppShell({
  portalLabel,
  userName,
  roleLabel,
  clinicDateLabel,
  navItems,
  children,
}: {
  portalLabel: string;
  userName: string;
  roleLabel: string;
  clinicDateLabel: string;
  navItems: NavItem[];
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#f4f8f8] text-[#173448]">
      {/* Mobile Scrim */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#173448]/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-[#dce6e9] bg-white px-4 py-6 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-1.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#087e83] text-white shadow-sm shadow-[#087e83]/25">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold leading-none tracking-tight text-[#173448]">
                Shifa<span className="text-[#087e83]">Care</span>
              </div>
              <div className="mt-1 text-[9px] font-bold tracking-[0.18em] text-[#657987]">
                FAMILY CLINIC
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-[#657987] hover:bg-[#edf7f6] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-8 px-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8598a4]">
          Menu
        </div>

        <nav className="mt-2.5 flex-1 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.onClick?.();
                setMobileOpen(false);
              }}
              className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] transition ${
                item.active
                  ? "bg-[#e5f5f2] font-bold text-[#087e83]"
                  : "font-medium text-[#526a7a] hover:bg-[#f0f7f6] hover:text-[#173448]"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.active && (
                <span className="absolute right-0 h-6 w-1 rounded-l-full bg-[#087e83]" />
              )}
            </button>
          ))}
        </nav>

        <div className="mt-auto space-y-3 border-t border-[#ebf1f3] pt-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-[#f4f8f8] p-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#dff1ef] text-[#087e83]">
              <Stethoscope className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#173448]">
                Islamabad Clinic
              </div>
              <div className="text-[11px] text-[#657987]">
                Mon–Fri · 30 min slots
              </div>
            </div>
          </div>
          <div className="px-1 text-[11px] text-[#889aa6]">
            Closed Saturday & Sunday
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#dce6e9] bg-white px-4 sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-[#dce6e9] p-2 text-[#173448] hover:bg-[#edf7f6] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden text-xs text-[#657987] sm:block">
              ShifaCare <span className="px-1.5 text-[#a7b9c2]">/</span>{" "}
              <span className="font-semibold text-[#173448]">{portalLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6e9e6] bg-[#f0f8f7] px-2.5 py-1.5 text-[11px] font-semibold text-[#236368] sm:px-3 sm:text-xs">
              <Calendar className="h-3.5 w-3.5 text-[#087e83]" />
              Clinic date: {clinicDateLabel}
            </span>

            <div className="hidden items-center gap-2.5 border-l border-[#dce6e9] pl-4 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e0f5f3] text-xs font-bold text-[#087e83]">
                {getInitials(userName)}
              </div>
              <div className="leading-tight">
                <div className="text-xs font-bold text-[#173448]">{userName}</div>
                <div className="text-[10px] font-medium uppercase tracking-wide text-[#657987]">
                  {roleLabel}
                </div>
              </div>
            </div>

            <LogoutButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-7 sm:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
