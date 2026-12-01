import type { ReactNode } from "react";
import { motion } from "motion/react";
import { TeamAvatar } from "./TeamAvatar";

interface RevealCardProps {
  name: string;
  color: string;
  place: number;
  total: number;
  children?: ReactNode;
}

export function RevealCard({ name, color, place, total, children }: RevealCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.5, rotate: -4 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: "spring", stiffness: 220, damping: 16 }}
      className="flex w-full max-w-3xl flex-col items-center rounded-modal border border-line bg-surface px-8 py-10 text-center shadow-4"
    >
      <p className="rounded-full bg-accent-soft px-4 py-1 font-bold text-ink">
        Startplatz {place} von {total}
      </p>
      <TeamAvatar name={name} color={color} className="mt-6 text-[5.5rem]" />
      <h1 className="mt-5 text-[clamp(2.5rem,6vw,5.5rem)] leading-[1.05] font-extrabold break-words text-balance">
        {name}
      </h1>
      {children}
    </motion.div>
  );
}
