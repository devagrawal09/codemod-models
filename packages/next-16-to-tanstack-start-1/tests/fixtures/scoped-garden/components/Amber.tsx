'use client';
// Harmless documentation: <style jsx> is compiled here. 🌱
export default function Amber({visible}: {visible: boolean}) {
  const note = '<style jsx>';
  return <section title={note}>{visible && <div data-scope="amber" className="tile">Amber
    <style jsx>{`
      .tile { color: rgb(180, 40, 20); animation: drift 4s linear infinite; }
      .tile::before { content: "A"; }
      @media (min-width: 600px) { .tile { background-color: rgb(255, 240, 200); } }
      @keyframes drift { from { opacity: .4; } to { opacity: 1; } }
    `}</style>
  </div>}</section>;
}
