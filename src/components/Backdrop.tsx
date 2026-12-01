// Stage scenery: large flat shapes in the accent colour. Purely decorative.
export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute -top-40 -right-32 size-[34rem] rounded-full bg-accent opacity-[0.07]" />
      <div className="absolute -bottom-52 -left-40 size-[40rem] rounded-full bg-accent opacity-[0.10]" />
      <div className="absolute top-[38%] left-[6%] size-24 rotate-12 rounded-card bg-accent opacity-[0.10]" />
      <div className="absolute right-[9%] bottom-[12%] size-40 rounded-full border-[18px] border-accent opacity-[0.08]" />
    </div>
  );
}
