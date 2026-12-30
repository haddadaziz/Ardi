"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { logout } from "@/app/actions";
import type { User } from "@/lib/api";
import { Avatar } from "./ui/avatar";
import { Button } from "./ui/button";

export function AccountMenu({ user }: { user: User }) {
  const t = useTranslations("Account");
  const [isOpen, setIsOpen] = useState(false);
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
        aria-label={t("open")}
        className="block cursor-pointer rounded-full transition duration-200 hover:ring-3 hover:ring-lime/25 active:scale-95"
      >
        <Avatar name={user.fullName} className="size-11" />
      </button>
      {isOpen && (
        <div className="absolute end-0 top-full z-10 mt-2 w-72 animate-reveal rounded-2xl border border-line bg-surface p-5 shadow-2xl shadow-black/50">
          <p className="font-semibold wrap-anywhere">{user.fullName}</p>
          <p className="text-sm wrap-anywhere text-muted">{user.email}</p>
          <p className="mt-1 text-sm text-lime">{t(`roles.${user.role}`)}</p>
          <form action={logout} className="mt-4">
            <Button variant="outline">{t("logout")}</Button>
          </form>
        </div>
      )}
    </div>
  );
}
