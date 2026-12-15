const GLYPHS = "01?:=()[]{}<>+*#;defiforprintin?";

// Seeded so server and client render the same columns.
function makeColumns(columns: number, seed: number) {
  let s = seed;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  return Array.from({ length: columns }, (_, i) => {
    let text = "";
    for (let j = 0; j < 50; j++) text += GLYPHS[Math.floor(rnd() * GLYPHS.length)] + "\n";
    const dur = 8 + rnd() * 12;
    return {
      text,
      head: GLYPHS[Math.floor(rnd() * 12)],
      flick: i % 4 === 1,
      dim: i % 3 === 2,
      style: { left: i * 40, animationDuration: `${dur.toFixed(1)}s`, animationDelay: `${(-rnd() * dur).toFixed(1)}s` },
    };
  });
}

export function Rain({ columns = 48, seed = 11 }: { columns?: number; seed?: number }) {
  const cols = makeColumns(columns, seed);
  return (
    <div className="rain" aria-hidden="true">
      {cols.map((c, i) => (
        <div key={i} className={c.dim ? "rain-col dim" : "rain-col"} style={c.style}>
          <span className={c.flick ? "flick" : undefined}>{c.text}</span>
          <b>{c.head}</b>
        </div>
      ))}
    </div>
  );
}
