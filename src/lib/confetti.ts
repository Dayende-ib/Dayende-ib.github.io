const COLORS = ["#4b8cf7", "#34d399", "#fbbf24", "#f472b6", "#f3f4f7"];
const PIECES = 90;

/** Pluie de confettis sans dépendance ; rien si les animations sont réduites. */
export function launchConfetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:130";
  document.body.appendChild(layer);

  const animations = Array.from({ length: PIECES }, (_, index) => {
    const piece = document.createElement("span");
    const size = 6 + Math.random() * 6;
    piece.style.cssText = `position:absolute;top:-20px;left:${Math.random() * 100}%;width:${size}px;height:${size * 0.45}px;border-radius:1px;background:${COLORS[index % COLORS.length]}`;
    layer.appendChild(piece);

    return piece.animate(
      [
        { transform: "translate3d(0,0,0) rotate(0deg)", opacity: 1 },
        {
          transform: `translate3d(${(Math.random() - 0.5) * 220}px, ${window.innerHeight + 40}px, 0) rotate(${(Math.random() - 0.5) * 1080}deg)`,
          opacity: 0.8
        }
      ],
      { duration: 1800 + Math.random() * 1400, delay: Math.random() * 300, easing: "cubic-bezier(0.25, 0.5, 0.5, 1)", fill: "forwards" }
    );
  });

  Promise.all(animations.map((animation) => animation.finished)).then(
    () => layer.remove(),
    () => layer.remove()
  );
}
