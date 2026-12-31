"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { logout } from "@/app/actions";
import type { User } from "@/lib/api";
import { ResendLink } from "./auth/resend-link";
import { Avatar } from "./ui/avatar";
import { Button, buttonStyle } from "./ui/button";

export function AccountMenu({ user }: { user: User }) {
  const t = useTranslations("Account");
  const [isOpen, setIsOpen] = useState(false);
  // A technician without a farm has a whole page for it.
  const needsAddress =
    !user.isEmailVerified && (user.role === "MANAGER" || user.farmId !== null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    function closeOutside({ target }: PointerEvent) {
      if (!menu.current?.contains(target as Node)) setIsOpen(false);
    }
    function closeOnEscape({ key }: KeyboardEvent) {
      if (key !== "Escape") return;
      setIsOpen(false);
      menu.current?.querySelector("button")?.focus();
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div ref={menu} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={t(needsAddress ? "openUnverified" : "open")}
        className="relative block cursor-pointer rounded-full transition duration-200 hover:ring-3 hover:ring-lime/25 active:scale-95"
      >
        <Avatar name={user.fullName} className="size-11" />
        {needsAddress && (
          <span
            aria-hidden="true"
            className="absolute -end-0.5 -top-0.5 size-3.5 rounded-full bg-alert ring-2 ring-ground"
          />
        )}
      </button>
      {isOpen && (
        <div className="absolute end-0 top-full z-10 mt-2 w-72 animate-reveal rounded-2xl border border-line bg-surface p-5 shadow-2xl shadow-black/50">
          <p className="font-semibold wrap-anywhere">{user.fullName}</p>
          <p className="text-sm wrap-anywhere text-muted">{user.email}</p>
          <p className="mt-1 text-sm text-lime">{t(`roles.${user.role}`)}</p>
          {needsAddress && (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-pretty text-alert">
                {t("unverified")}
              </p>
              <ResendLink />
            </div>
          )}
          <Link
            href="/compte"
            onClick={() => setIsOpen(false)}
            className={`${buttonStyle("outline")} mt-4`}
          >
            {t("edit")}
          </Link>
          {/* The bar of a phone has no room for it. */}
          {user.role === "MANAGER" && user.farmId && (
            <Link
              href="/equipe"
              onClick={() => setIsOpen(false)}
              className={`${buttonStyle("outline")} mt-3 lg:hidden`}
            >
              {t("team")}
            </Link>
          )}
          <form action={logout} className="mt-3">
            <Button variant="outline">{t("logout")}</Button>
          </form>
        </div>
      )}
    </div>
  );
}
